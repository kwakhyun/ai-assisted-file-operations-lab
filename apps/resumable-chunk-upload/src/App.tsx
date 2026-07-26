import { useEffect, useRef, useReducer } from 'react';
import type { ChangeEvent } from 'react';
import { AppHeader } from './components/AppHeader';
import { ChunkGrid } from './components/ChunkGrid';
import { UploadPicker } from './components/UploadPicker';
import { UploadProgress } from './components/UploadProgress';
import { UploadSummary } from './components/UploadSummary';
import { completeUpload, getUploadStatus, initUpload, uploadChunk } from './upload/api';
import {
  MAX_CHUNK_RETRIES,
  MAX_CONCURRENT_CHUNKS,
  canComplete,
  countFailedChunks,
  getChunk,
  createMockFile,
  createSessionFromFile,
  getBackoffDelayMs,
  getRetryPlanAfterFailure,
  markServerUploadedChunks,
  mergeRestoredServerStatus,
  selectNextChunkBatch
} from './upload/chunkModel';
import {
  clearPersistedSession,
  getErrorSimulation,
  restoreSessionFromStorage,
  saveSession,
  setErrorSimulation
} from './upload/storage';
import type { UploadSession } from './types';
import { initialAppState, reducer } from './upload/sessionReducer';

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timeout);
        reject(new DOMException('Upload cancelled', 'AbortError'));
      },
      { once: true }
    );
  });
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError';
}

function toErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.';
}

export function App() {
  const [state, dispatch] = useReducer(reducer, initialAppState);

  const sessionRef = useRef<UploadSession | null>(null);
  const fileRef = useRef<File | null>(null);
  const runningRef = useRef<Map<number, AbortController>>(new Map());
  const completingRef = useRef(false);
  const syncedRestoredUploadIdsRef = useRef<Set<string>>(new Set());

  sessionRef.current = state.session;
  fileRef.current = state.file;

  useEffect(() => {
    const restored = restoreInitialSession();
    dispatch({
      type: 'restore',
      session: restored.session,
      file: restored.file,
      errorSimulation: restored.errorSimulation
    });
  }, []);

  useEffect(
    () => () => {
      stopRunningUploads();
    },
    []
  );

  useEffect(() => {
    setErrorSimulation(state.errorSimulation);
  }, [state.errorSimulation]);

  useEffect(() => {
    if (state.session) {
      saveSession(state.session);
    }
  }, [state.session]);

  useEffect(() => {
    const session = state.session;
    if (!session?.restored || syncedRestoredUploadIdsRef.current.has(session.uploadId)) {
      return;
    }

    syncedRestoredUploadIdsRef.current.add(session.uploadId);
    void syncRestoredServerStatus(session.uploadId);
  }, [state.session?.restored, state.session?.uploadId]);

  useEffect(() => {
    if (!state.session || state.session.status !== 'uploading') {
      return;
    }

    if (canComplete(state.session) && runningRef.current.size === 0 && !completingRef.current) {
      completingRef.current = true;
      const uploadId = state.session.uploadId;
      void completeUpload(state.session)
        .then(() => {
          if (isCurrentUpload(uploadId)) {
            dispatch({ type: 'complete' });
          }
        })
        .catch((error) =>
          isCurrentUpload(uploadId)
            ? dispatch({
                type: 'set-status',
                status: 'failed',
                message: error instanceof Error ? error.message : 'Complete request failed'
              })
            : undefined
        )
        .finally(() => {
          completingRef.current = false;
        });
      return;
    }

    const nextChunks = selectNextChunkBatch(state.session, new Set(runningRef.current.keys()));
    nextChunks.forEach((chunk) => {
      const file = fileRef.current;
      const session = sessionRef.current;
      if (!file || !session || runningRef.current.has(chunk.index)) {
        return;
      }

      const controller = new AbortController();
      runningRef.current.set(chunk.index, controller);
      void runChunkUpload(session.uploadId, chunk.index, controller);
    });
  }, [state.session]);

  async function runChunkUpload(uploadId: string, chunkIndex: number, controller: AbortController) {
    let retryCount = sessionRef.current ? getChunk(sessionRef.current, chunkIndex).retryCount : 0;

    while (!controller.signal.aborted) {
      const session = sessionRef.current;
      const file = fileRef.current;
      if (!session || !file || session.uploadId !== uploadId || session.status !== 'uploading') {
        break;
      }

      if (retryCount === 0) {
        dispatch({ type: 'chunk-uploading', uploadId, index: chunkIndex });
      } else {
        dispatch({
          type: 'chunk-retrying',
          uploadId,
          index: chunkIndex,
          retryCount,
          message: `${getBackoffDelayMs(retryCount) / 1000}s 후 재시도 중`
        });
      }

      try {
        const startedAt = performance.now();
        await uploadChunk(session, chunkIndex, file, controller.signal);
        if (!isCurrentUpload(uploadId) || controller.signal.aborted) {
          break;
        }
        const currentSession = sessionRef.current;
        if (!currentSession) {
          break;
        }
        const elapsedSeconds = Math.max((performance.now() - startedAt) / 1000, 0.001);
        const speedMbps = getChunk(currentSession, chunkIndex).size / 1024 / 1024 / elapsedSeconds;
        dispatch({ type: 'chunk-uploaded', uploadId, index: chunkIndex, speedMbps });
        break;
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) {
          break;
        }
        if (!isCurrentUpload(uploadId)) {
          break;
        }

        const retryPlan = getRetryPlanAfterFailure(retryCount);
        if (!retryPlan) {
          dispatch({
            type: 'chunk-failed',
            uploadId,
            index: chunkIndex,
            retryCount: MAX_CHUNK_RETRIES,
            message: toErrorMessage(error)
          });
          break;
        }

        retryCount = retryPlan.retryCount;
        dispatch({
          type: 'chunk-retrying',
          uploadId,
          index: chunkIndex,
          retryCount,
          message: `네트워크 오류: ${retryPlan.delayMs / 1000}s 후 재시도`
        });
        await sleep(retryPlan.delayMs, controller.signal).catch(() => undefined);
      }
    }

    if (runningRef.current.get(chunkIndex) === controller) {
      runningRef.current.delete(chunkIndex);
    }
  }

  async function prepareSession(session: UploadSession, file: File, startImmediately = false) {
    dispatch({ type: 'set-preparing', preparing: true });
    try {
      const initStatus = await initUpload(session);
      const serverStatus = await getUploadStatus(initStatus.uploadId);
      const merged = {
        ...markServerUploadedChunks(session, serverStatus.uploadedChunks),
        status: serverStatus.completed ? 'completed' : startImmediately ? 'uploading' : 'ready',
        message: serverStatus.uploadedChunks.length
          ? `${serverStatus.uploadedChunks.length}개 청크를 서버 상태에서 복원했습니다.`
          : '업로드 준비가 완료되었습니다.'
      } satisfies UploadSession;
      dispatch({ type: 'set-session', session: merged, file });
    } catch (error) {
      const message = `업로드 준비 실패: ${toErrorMessage(error)}`;
      const currentSession = sessionRef.current;
      if (currentSession) {
        dispatch({
          type: 'set-status',
          status: currentSession.status === 'uploading' ? 'paused' : currentSession.status,
          message
        });
      } else {
        dispatch({ type: 'set-message', message });
      }
    } finally {
      dispatch({ type: 'set-preparing', preparing: false });
    }
  }

  async function syncRestoredServerStatus(uploadId: string) {
    try {
      const serverStatus = await getUploadStatus(uploadId);
      const session = sessionRef.current;
      if (!session || session.uploadId !== uploadId || !session.restored) {
        return;
      }

      dispatch({
        type: 'set-session',
        session: mergeRestoredServerStatus(session, serverStatus),
        file: fileRef.current
      });
    } catch (error) {
      const session = sessionRef.current;
      if (!session || session.uploadId !== uploadId || !session.restored) {
        return;
      }

      dispatch({
        type: 'set-status',
        status: session.status,
        message:
          error instanceof Error
            ? `서버 상태 동기화 실패: ${error.message}`
            : '서버 상태 동기화에 실패했습니다.'
      });
    }
  }

  async function handleMockFile(sizeMB: number) {
    stopRunningUploads();
    pauseCurrentSessionIfUploading();
    const file = createMockFile(sizeMB, `large-${sizeMB}mb.bin`);
    const session = createSessionFromFile(file, 'mock', sizeMB);
    await prepareSession(session, file, false);
  }

  async function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    stopRunningUploads();
    pauseCurrentSessionIfUploading();
    if (state.session && state.session.fileName === file.name && state.session.fileSize === file.size) {
      await prepareSession({ ...state.session, sourceKind: 'file', mockSizeMB: null }, file, false);
      return;
    }

    const session = createSessionFromFile(file, 'file', null);
    await prepareSession(session, file, false);
  }

  async function handleStart() {
    const session = state.session;
    let file = state.file;
    if (!session) {
      return;
    }

    if (!file && session.sourceKind === 'mock' && session.mockSizeMB) {
      file = createMockFile(session.mockSizeMB, session.fileName);
    }

    if (!file) {
      dispatch({
        type: 'set-status',
        status: 'ready',
        message: '실제 파일은 새로고침 후 동일 파일을 다시 선택해야 이어서 업로드할 수 있습니다.'
      });
      return;
    }

    await prepareSession(session, file, true);
  }

  function handlePause() {
    stopRunningUploads();
    dispatch({ type: 'pause' });
  }

  function handleReset(clearServer = false) {
    stopRunningUploads();
    if (clearServer && state.session) {
      localStorage.removeItem(`upload_${state.session.uploadId}`);
    }
    clearPersistedSession();
    dispatch({ type: 'reset' });
  }

  function isCurrentUpload(uploadId: string) {
    return sessionRef.current?.uploadId === uploadId;
  }

  function stopRunningUploads() {
    runningRef.current.forEach((controller) => controller.abort());
    runningRef.current.clear();
    completingRef.current = false;
  }

  function pauseCurrentSessionIfUploading() {
    if (sessionRef.current?.status === 'uploading') {
      dispatch({ type: 'pause' });
    }
  }

  const session = state.session;
  const failedChunks = countFailedChunks(session);
  const activeChunks = session?.activeChunkCount ?? 0;
  const canUpload = Boolean(session && session.status !== 'uploading' && session.status !== 'completed');
  const message = session?.message ?? state.message;

  return (
    <main className="page">
      <section className="shell">
        <AppHeader
          errorSimulation={state.errorSimulation}
          disabled={state.preparing}
          onErrorSimulationChange={(enabled) =>
            dispatch({ type: 'set-error-simulation', enabled })
          }
        />
        <UploadPicker
          disabled={state.preparing}
          onFileChange={(event) => void handleFileInput(event)}
          onMockFile={(sizeMB) => void handleMockFile(sizeMB)}
        />
        <UploadSummary
          session={session}
          activeChunks={activeChunks}
          maxConcurrentChunks={MAX_CONCURRENT_CHUNKS}
          failedChunks={failedChunks}
        />
        <UploadProgress
          session={session}
          failedChunks={failedChunks}
          canUpload={canUpload}
          disabled={state.preparing}
          message={message}
          onStart={() => void handleStart()}
          onPause={handlePause}
          onRetryFailed={() => dispatch({ type: 'retry-failed' })}
          onReset={() => handleReset(false)}
          onClearPersisted={() => handleReset(true)}
        />
        <ChunkGrid session={session} maxChunkRetries={MAX_CHUNK_RETRIES} />
      </section>
    </main>
  );
}

function restoreInitialSession() {
  const errorSimulation = getErrorSimulation();
  const session = restoreSessionFromStorage();
  if (!session) {
    return { session: null, file: null, errorSimulation };
  }

  const file =
    session.sourceKind === 'mock' && session.mockSizeMB
      ? createMockFile(session.mockSizeMB, session.fileName)
      : null;

  return {
    session: {
      ...session,
      status: session.status === 'uploading' ? 'paused' : session.status,
      errorSimulation
    },
    file,
    errorSimulation
  };
}
