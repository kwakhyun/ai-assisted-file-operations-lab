import { ChunkState, ServerUploadStatus, UploadSession } from '../types';

export const MB = 1024 * 1024;
export const DEFAULT_CHUNK_SIZE = 5 * MB;
export const MAX_CONCURRENT_CHUNKS = 3;
export const MAX_CHUNK_RETRIES = 3;

export function getBackoffDelayMs(retryAttempt: number) {
  return 1000 * 2 ** Math.max(0, retryAttempt - 1);
}

export function getRetryPlanAfterFailure(currentRetryCount: number) {
  const retryCount = currentRetryCount + 1;
  if (retryCount > MAX_CHUNK_RETRIES) {
    return null;
  }

  return {
    retryCount,
    delayMs: getBackoffDelayMs(retryCount)
  };
}

export function getChunk(session: Pick<UploadSession, 'uploadId' | 'chunks'>, chunkIndex: number) {
  const chunk = session.chunks[chunkIndex];
  if (!chunk) {
    throw new Error(`Missing chunk ${chunkIndex} for upload ${session.uploadId}`);
  }

  return chunk;
}

export function createChunks(fileSize: number, chunkSize = DEFAULT_CHUNK_SIZE): ChunkState[] {
  const totalChunks = Math.ceil(fileSize / chunkSize);

  return Array.from({ length: totalChunks }, (_, index) => {
    const start = index * chunkSize;
    const end = Math.min(start + chunkSize, fileSize);
    return {
      index,
      start,
      end,
      size: end - start,
      status: 'pending' as const,
      retryCount: 0,
      errorMessage: null,
      uploadedAt: null
    };
  });
}

export function getTotalChunks(fileSize: number, chunkSize = DEFAULT_CHUNK_SIZE) {
  return Math.ceil(fileSize / chunkSize);
}

export function createUploadId(fileName: string, fileSize: number, chunkSize = DEFAULT_CHUNK_SIZE) {
  const safeName = fileName.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  return `upload-${safeName}-${fileSize}-${chunkSize}`;
}

export function createMockFile(sizeMB: number, name = `mock-${sizeMB}mb.bin`) {
  return new File([new ArrayBuffer(sizeMB * MB)], name, {
    type: 'application/octet-stream'
  });
}

export function createSessionFromFile(
  file: File,
  sourceKind: 'file' | 'mock',
  mockSizeMB: number | null,
  chunkSize = DEFAULT_CHUNK_SIZE
): UploadSession {
  const chunks = createChunks(file.size, chunkSize);
  const now = Date.now();
  return recalculateSession({
    uploadId: createUploadId(file.name, file.size, chunkSize),
    fileName: file.name,
    fileSize: file.size,
    chunkSize,
    totalChunks: chunks.length,
    status: 'ready',
    progress: 0,
    uploadedBytes: 0,
    sourceKind,
    mockSizeMB,
    chunks,
    createdAt: now,
    updatedAt: now,
    restored: false,
    serverUploadedChunks: 0,
    activeChunkCount: 0,
    speedMbps: 0,
    errorSimulation: false,
    message: null
  });
}

export function markServerUploadedChunks(session: UploadSession, uploadedChunks: number[]) {
  const uploaded = new Set(uploadedChunks);
  return recalculateSession({
    ...session,
    chunks: session.chunks.map((chunk) =>
      uploaded.has(chunk.index)
        ? {
            ...chunk,
            status: 'uploaded' as const,
            errorMessage: null,
            uploadedAt: chunk.uploadedAt ?? Date.now()
          }
        : {
            ...chunk,
            status: 'pending' as const,
            retryCount: 0,
            errorMessage: null,
            uploadedAt: null
          }
    ),
    serverUploadedChunks: uploaded.size,
    updatedAt: Date.now()
  });
}

export function mergeRestoredServerStatus(
  session: UploadSession,
  serverStatus: Pick<ServerUploadStatus, 'uploadedChunks' | 'completed'>
) {
  const synced = markServerUploadedChunks(session, serverStatus.uploadedChunks);
  const status =
    serverStatus.completed
      ? 'completed'
      : synced.status === 'completed'
        ? 'ready'
        : synced.status;

  return recalculateSession({
    ...synced,
    status,
    message: serverStatus.uploadedChunks.length
      ? `서버 상태와 동기화했습니다. 저장된 청크 ${serverStatus.uploadedChunks.length}개를 확인했습니다.`
      : '서버 상태와 동기화했습니다. 저장된 청크가 없습니다.'
  });
}

export function selectNextChunkBatch(session: UploadSession, runningIndexes: Set<number>) {
  if (session.status !== 'uploading') {
    return [];
  }

  const available = MAX_CONCURRENT_CHUNKS - runningIndexes.size;
  if (available <= 0) {
    return [];
  }

  return session.chunks
    .filter((chunk) => {
      if (runningIndexes.has(chunk.index)) {
        return false;
      }
      return chunk.status === 'pending';
    })
    .slice(0, available);
}

export function canComplete(session: Pick<UploadSession, 'chunks'>) {
  return session.chunks.length > 0 && session.chunks.every((chunk) => chunk.status === 'uploaded');
}

export function recalculateSession(session: UploadSession): UploadSession {
  const uploadedBytes = session.chunks.reduce(
    (total, chunk) => total + (chunk.status === 'uploaded' ? chunk.size : 0),
    0
  );
  const activeChunkCount = session.chunks.filter(
    (chunk) => chunk.status === 'uploading' || chunk.status === 'retrying'
  ).length;
  const failedCount = session.chunks.filter((chunk) => chunk.status === 'failed').length;
  const progress = session.fileSize > 0 ? (uploadedBytes / session.fileSize) * 100 : 0;

  return {
    ...session,
    uploadedBytes,
    activeChunkCount,
    progress: Math.min(100, Math.max(0, progress)),
    status:
      session.status === 'completed'
        ? 'completed'
        : failedCount > 0 &&
            session.chunks.every((chunk) => chunk.status === 'uploaded' || chunk.status === 'failed')
          ? 'failed'
          : session.status,
    updatedAt: Date.now()
  };
}

export function countFailedChunks(session: UploadSession | null) {
  return session?.chunks.filter((chunk) => chunk.status === 'failed').length ?? 0;
}
