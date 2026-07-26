import { PersistedUploadSession, UploadSession } from '../types';
import { recalculateSession } from './chunkModel';

export const CLIENT_SESSION_KEY = 'task3_upload_sessions';
export const ERROR_SIMULATION_KEY = 'task3_error_simulation';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getStorage(storage?: StorageLike) {
  return storage ?? window.localStorage;
}

function toPersisted(session: UploadSession): PersistedUploadSession {
  return {
    uploadId: session.uploadId,
    fileName: session.fileName,
    fileSize: session.fileSize,
    chunkSize: session.chunkSize,
    totalChunks: session.totalChunks,
    sourceKind: session.sourceKind,
    mockSizeMB: session.mockSizeMB,
    chunks: session.chunks,
    status: session.status,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt
  };
}

export function saveSession(session: UploadSession, storage?: StorageLike) {
  getStorage(storage).setItem(CLIENT_SESSION_KEY, JSON.stringify(toPersisted(session)));
}

export function loadPersistedSession(storage?: StorageLike): PersistedUploadSession | null {
  const raw = getStorage(storage).getItem(CLIENT_SESSION_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as PersistedUploadSession;
  } catch {
    return null;
  }
}

export function restoreSessionFromStorage(storage?: StorageLike): UploadSession | null {
  const persisted = loadPersistedSession(storage);
  if (!persisted) {
    return null;
  }

  return recalculateSession({
    ...persisted,
    progress: 0,
    uploadedBytes: 0,
    restored: true,
    serverUploadedChunks: persisted.chunks.filter((chunk) => chunk.status === 'uploaded').length,
    activeChunkCount: 0,
    speedMbps: 0,
    errorSimulation: getErrorSimulation(storage),
    message:
      persisted.sourceKind === 'mock'
        ? '복원된 mock 업로드입니다. 바로 이어서 업로드할 수 있습니다.'
        : '복원된 실제 파일 업로드입니다. 동일 파일을 다시 선택하면 이어서 업로드할 수 있습니다.'
  });
}

export function clearPersistedSession(storage?: StorageLike) {
  getStorage(storage).removeItem(CLIENT_SESSION_KEY);
}

export function setErrorSimulation(enabled: boolean, storage?: StorageLike) {
  getStorage(storage).setItem(ERROR_SIMULATION_KEY, enabled ? 'true' : 'false');
}

export function getErrorSimulation(storage?: StorageLike) {
  return getStorage(storage).getItem(ERROR_SIMULATION_KEY) === 'true';
}

export function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    }
  };
}
