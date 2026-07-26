import {
  DEFAULT_CHUNK_SIZE,
  MAX_CONCURRENT_CHUNKS,
  createChunks,
  createMockFile,
  createSessionFromFile,
  getBackoffDelayMs,
  getChunk,
  getRetryPlanAfterFailure,
  markServerUploadedChunks,
  mergeRestoredServerStatus,
  recalculateSession,
  selectNextChunkBatch
} from '../upload/chunkModel';
import { initialAppState, reducer } from '../upload/sessionReducer';
import {
  clearPersistedSession,
  createMemoryStorage,
  getErrorSimulation,
  restoreSessionFromStorage,
  saveSession,
  setErrorSimulation
} from '../upload/storage';

const MB = 1024 * 1024;

describe('chunk splitting', () => {
  it('splits mock files into 5MB chunks', () => {
    expect(createChunks(50 * MB)).toHaveLength(10);
    expect(createChunks(100 * MB)).toHaveLength(20);
    expect(createChunks(200 * MB)).toHaveLength(40);
  });

  it('calculates the last chunk size when file size is not divisible by chunk size', () => {
    const chunks = createChunks(12 * MB + 123);
    expect(chunks).toHaveLength(3);
    expect(chunks[2]).toMatchObject({
      start: 10 * MB,
      end: 12 * MB + 123,
      size: 2 * MB + 123
    });
  });

  it('reads chunks through an explicit bounds-checked helper', () => {
    const session = createSessionFromFile(createMockFile(50), 'mock', 50);

    expect(getChunk(session, 0)).toMatchObject({ index: 0, size: 5 * MB });
    expect(() => getChunk(session, 99)).toThrow('Missing chunk 99');
  });
});

describe('chunk scheduler', () => {
  it('limits active chunk selection to three concurrent chunks', () => {
    const session = {
      ...createSessionFromFile(createMockFile(50), 'mock', 50),
      status: 'uploading' as const
    };
    const batch = selectNextChunkBatch(session, new Set());
    expect(batch).toHaveLength(MAX_CONCURRENT_CHUNKS);
    expect(batch.map((chunk) => chunk.index)).toEqual([0, 1, 2]);
  });

  it('skips already uploaded chunks and currently running chunks', () => {
    const session = markServerUploadedChunks(
      {
        ...createSessionFromFile(createMockFile(50), 'mock', 50),
        status: 'uploading' as const
      },
      [0, 1, 4]
    );
    const batch = selectNextChunkBatch(session, new Set([2]));
    expect(batch.map((chunk) => chunk.index)).toEqual([3, 5]);
  });

  it('treats server uploaded chunks as the source of truth when merging status', () => {
    const locallyUploaded = markServerUploadedChunks(createSessionFromFile(createMockFile(50), 'mock', 50), [
      0,
      1,
      4
    ]);
    const synced = markServerUploadedChunks(locallyUploaded, [1]);

    expect(synced.serverUploadedChunks).toBe(1);
    expect(synced.chunks[1]).toMatchObject({ status: 'uploaded' });
    expect(synced.chunks[0]).toMatchObject({
      status: 'pending',
      retryCount: 0,
      errorMessage: null,
      uploadedAt: null
    });
    expect(synced.chunks[4]).toMatchObject({
      status: 'pending',
      retryCount: 0,
      errorMessage: null,
      uploadedAt: null
    });
  });

  it('continues selecting pending chunks even when another chunk has failed', () => {
    const session = createSessionFromFile(createMockFile(50), 'mock', 50);
    const updated = recalculateSession({
      ...session,
      status: 'uploading',
      chunks: session.chunks.map((chunk) =>
        chunk.index === 0 ? { ...chunk, status: 'failed', retryCount: 3 } : chunk
      )
    });
    const batch = selectNextChunkBatch(updated, new Set());
    expect(batch.map((chunk) => chunk.index)).toEqual([1, 2, 3]);
  });
});

describe('retry and completion state', () => {
  it('uses exponential backoff of 1s, 2s, and 4s', () => {
    expect(getBackoffDelayMs(1)).toBe(1000);
    expect(getBackoffDelayMs(2)).toBe(2000);
    expect(getBackoffDelayMs(3)).toBe(4000);
  });

  it('schedules three retry attempts before marking a chunk failed', () => {
    const plans = [];
    let retryCount = 0;

    while (true) {
      const plan = getRetryPlanAfterFailure(retryCount);
      if (!plan) {
        break;
      }
      plans.push(plan);
      retryCount = plan.retryCount;
    }

    expect(plans).toEqual([
      { retryCount: 1, delayMs: 1000 },
      { retryCount: 2, delayMs: 2000 },
      { retryCount: 3, delayMs: 4000 }
    ]);
    expect(getRetryPlanAfterFailure(3)).toBeNull();
  });

  it('marks the session failed only when remaining chunks are uploaded or failed', () => {
    const session = createSessionFromFile(createMockFile(10), 'mock', 10);
    const withOneFailed = recalculateSession({
      ...session,
      status: 'uploading',
      chunks: session.chunks.map((chunk) =>
        chunk.index === 0 ? { ...chunk, status: 'failed', retryCount: 3 } : chunk
      )
    });
    expect(withOneFailed.status).toBe('uploading');

    const terminal = recalculateSession({
      ...withOneFailed,
      chunks: withOneFailed.chunks.map((chunk) =>
        chunk.index === 1 ? { ...chunk, status: 'uploaded' } : chunk
      )
    });
    expect(terminal.status).toBe('failed');
  });

  it('calculates completion only when every chunk is uploaded', () => {
    const session = createSessionFromFile(createMockFile(10), 'mock', 10);
    const completed = recalculateSession({
      ...session,
      chunks: session.chunks.map((chunk) => ({ ...chunk, status: 'uploaded' as const }))
    });
    expect(completed.progress).toBe(100);
    expect(completed.uploadedBytes).toBe(10 * MB);
  });
});

describe('session reducer guards', () => {
  it('ignores stale chunk actions from a previous upload session', () => {
    const previousSession = createSessionFromFile(createMockFile(50), 'mock', 50);
    const currentSession = createSessionFromFile(createMockFile(100), 'mock', 100);
    const state = {
      ...initialAppState,
      session: currentSession
    };

    const next = reducer(state, {
      type: 'chunk-uploaded',
      uploadId: previousSession.uploadId,
      index: 0,
      speedMbps: 10
    });

    expect(next.session?.uploadId).toBe(currentSession.uploadId);
    expect(next.session?.chunks.filter((chunk) => chunk.status === 'uploaded')).toHaveLength(0);
  });
});

describe('localStorage persistence', () => {
  it('serializes and restores session metadata without a File object', () => {
    const storage = createMemoryStorage();
    const session = markServerUploadedChunks(createSessionFromFile(createMockFile(50), 'mock', 50), [
      0,
      1,
      2
    ]);
    saveSession(session, storage);
    const restored = restoreSessionFromStorage(storage);

    expect(restored?.uploadId).toBe(session.uploadId);
    expect(restored?.mockSizeMB).toBe(50);
    expect(restored?.chunks.filter((chunk) => chunk.status === 'uploaded')).toHaveLength(3);
    clearPersistedSession(storage);
    expect(restoreSessionFromStorage(storage)).toBeNull();
  });

  it('syncs restored session metadata with server status after reload', () => {
    const session = {
      ...createSessionFromFile(createMockFile(50), 'mock', 50),
      restored: true,
      status: 'paused' as const
    };
    const synced = mergeRestoredServerStatus(session, {
      uploadedChunks: [0, 1, 2, 3],
      completed: false
    });

    expect(synced.serverUploadedChunks).toBe(4);
    expect(synced.status).toBe('paused');
    expect(synced.chunks.filter((chunk) => chunk.status === 'uploaded')).toHaveLength(4);
    expect(synced.message).toContain('저장된 청크 4개');

    const completed = mergeRestoredServerStatus(synced, {
      uploadedChunks: synced.chunks.map((chunk) => chunk.index),
      completed: true
    });
    expect(completed.status).toBe('completed');
    expect(completed.progress).toBe(100);
  });

  it('keeps default chunk size at 5MB', () => {
    expect(DEFAULT_CHUNK_SIZE).toBe(5 * MB);
  });

  it('keeps mock error simulation off until explicitly enabled', () => {
    const storage = createMemoryStorage();

    expect(getErrorSimulation(storage)).toBe(false);
    setErrorSimulation(true, storage);
    expect(getErrorSimulation(storage)).toBe(true);
    setErrorSimulation(false, storage);
    expect(getErrorSimulation(storage)).toBe(false);
  });
});
