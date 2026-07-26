import type { ChunkState, SessionStatus, UploadSession } from '../types';
import { recalculateSession } from './chunkModel';

export interface AppState {
  session: UploadSession | null;
  file: File | null;
  errorSimulation: boolean;
  preparing: boolean;
  message: string | null;
}

export type AppAction =
  | { type: 'restore'; session: UploadSession | null; file: File | null; errorSimulation: boolean }
  | { type: 'set-session'; session: UploadSession; file: File | null }
  | { type: 'set-status'; status: SessionStatus; message?: string | null }
  | { type: 'set-message'; message: string | null }
  | { type: 'set-preparing'; preparing: boolean }
  | { type: 'set-error-simulation'; enabled: boolean }
  | { type: 'chunk-uploading'; uploadId: string; index: number }
  | { type: 'chunk-retrying'; uploadId: string; index: number; retryCount: number; message: string }
  | { type: 'chunk-uploaded'; uploadId: string; index: number; speedMbps: number }
  | { type: 'chunk-failed'; uploadId: string; index: number; retryCount: number; message: string }
  | { type: 'retry-failed' }
  | { type: 'pause' }
  | { type: 'complete' }
  | { type: 'reset' };

export const initialAppState: AppState = {
  session: null,
  file: null,
  errorSimulation: false,
  preparing: false,
  message: null
};

function updateSessionChunk(
  session: UploadSession,
  index: number,
  update: (chunk: ChunkState) => ChunkState
) {
  return recalculateSession({
    ...session,
    chunks: session.chunks.map((chunk) => (chunk.index === index ? update(chunk) : chunk))
  });
}

function isCurrentUploadAction(state: AppState, uploadId: string) {
  return state.session?.uploadId === uploadId;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled app action: ${JSON.stringify(value)}`);
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'restore':
      return {
        session: action.session,
        file: action.file,
        errorSimulation: action.errorSimulation,
        preparing: false,
        message: null
      };
    case 'set-session':
      return {
        ...state,
        session: action.session,
        file: action.file,
        preparing: false,
        message: null
      };
    case 'set-status':
      return state.session
        ? {
            ...state,
            session: recalculateSession({
              ...state.session,
              status: action.status,
              message: action.message ?? state.session.message
            })
          }
        : {
            ...state,
            message: action.message ?? state.message
          };
    case 'set-message':
      return {
        ...state,
        message: action.message
      };
    case 'set-preparing':
      return {
        ...state,
        preparing: action.preparing
      };
    case 'set-error-simulation':
      return {
        ...state,
        errorSimulation: action.enabled,
        session: state.session
          ? {
              ...state.session,
              errorSimulation: action.enabled
            }
          : null
      };
    case 'chunk-uploading':
      return state.session && isCurrentUploadAction(state, action.uploadId)
        ? {
            ...state,
            session: updateSessionChunk(state.session, action.index, (chunk) => ({
              ...chunk,
              status: 'uploading',
              errorMessage: null
            }))
          }
        : state;
    case 'chunk-retrying':
      return state.session && isCurrentUploadAction(state, action.uploadId)
        ? {
            ...state,
            session: updateSessionChunk(state.session, action.index, (chunk) => ({
              ...chunk,
              status: 'retrying',
              retryCount: action.retryCount,
              errorMessage: action.message
            }))
          }
        : state;
    case 'chunk-uploaded':
      return state.session && isCurrentUploadAction(state, action.uploadId)
        ? {
            ...state,
            session: {
              ...updateSessionChunk(state.session, action.index, (chunk) => ({
                ...chunk,
                status: 'uploaded',
                errorMessage: null,
                uploadedAt: Date.now()
              })),
              speedMbps: action.speedMbps,
              message: null
            }
          }
        : state;
    case 'chunk-failed':
      return state.session && isCurrentUploadAction(state, action.uploadId)
        ? {
            ...state,
            session: updateSessionChunk(state.session, action.index, (chunk) => ({
              ...chunk,
              status: 'failed',
              retryCount: action.retryCount,
              errorMessage: action.message
            }))
          }
        : state;
    case 'retry-failed':
      return state.session
        ? {
            ...state,
            session: recalculateSession({
              ...state.session,
              status: 'uploading',
              chunks: state.session.chunks.map((chunk) =>
                chunk.status === 'failed'
                  ? {
                      ...chunk,
                      status: 'pending',
                      retryCount: 0,
                      errorMessage: null
                    }
                  : chunk
              ),
              message: '실패한 청크를 다시 대기 상태로 전환했습니다.'
            })
          }
        : state;
    case 'pause':
      return state.session
        ? {
            ...state,
            session: recalculateSession({
              ...state.session,
              status: 'paused',
              chunks: state.session.chunks.map((chunk) =>
                chunk.status === 'uploading' || chunk.status === 'retrying'
                  ? {
                      ...chunk,
                      status: 'pending'
                    }
                  : chunk
              ),
              message: '업로드가 일시정지되었습니다.'
            })
          }
        : state;
    case 'complete':
      return state.session
        ? {
            ...state,
            session: recalculateSession({
              ...state.session,
              status: 'completed',
              progress: 100,
              message: '모든 청크 업로드가 완료되었습니다.'
            })
          }
        : state;
    case 'reset':
      return {
        session: null,
        file: null,
        errorSimulation: state.errorSimulation,
        preparing: false,
        message: null
      };
    default:
      return assertNever(action);
  }
}
