import { create } from 'zustand';
import { abortUpload } from '../upload/uploadRuntime';
import type { QueueFileInput, UploadItem, UploadStatus } from '../types';
import { summarizeQueue, transitionUploadStatus } from '../upload/queueModel';

interface UploadQueueState {
  items: UploadItem[];
  activeItemId: string | null;
  summary: ReturnType<typeof summarizeQueue>;
  addFiles: (files: QueueFileInput[]) => void;
  removeItem: (id: string) => void;
  startItem: (id: string) => void;
  finishActiveItem: (id: string) => void;
  updateProgress: (
    id: string,
    progress: number,
    uploadedBytes: number,
    speedMbps: number,
    etaSeconds: number | null
  ) => void;
  updateRetry: (id: string, retryCount: number, message: string) => void;
  markCompleted: (id: string) => void;
  markFailed: (id: string, message: string) => void;
  setItemError: (id: string, message: string) => void;
  pauseItem: (id: string) => void;
  resumeItem: (id: string) => void;
  cancelItem: (id: string) => void;
  cancelAll: () => void;
  retryItem: (id: string) => void;
  clearCompleted: () => void;
}

function createUploadId() {
  return globalThis.crypto?.randomUUID?.() ?? `upload-${Date.now()}-${Math.random()}`;
}

function toUploadItem(input: QueueFileInput): UploadItem {
  const relativePath =
    input.relativePath || (input.file as File & { webkitRelativePath?: string }).webkitRelativePath;

  return {
    id: createUploadId(),
    file: input.file,
    name: input.file.name,
    size: input.file.size,
    relativePath: relativePath || input.file.name,
    status: 'pending',
    progress: 0,
    speedMbps: 0,
    etaSeconds: null,
    retryCount: 0,
    errorMessage: null,
    uploadedBytes: 0,
    createdAt: Date.now(),
    startedAt: null,
    completedAt: null
  };
}

function withSummary(items: UploadItem[]) {
  return {
    items,
    summary: summarizeQueue(items)
  };
}

function setStatus(item: UploadItem, status: UploadStatus): UploadItem {
  const nextStatus = transitionUploadStatus(item.status, status);
  if (nextStatus === item.status) {
    return item;
  }

  return {
    ...item,
    status: nextStatus
  };
}

function applyStatusUpdate(
  item: UploadItem,
  status: UploadStatus,
  update: (item: UploadItem) => UploadItem
) {
  const next = setStatus(item, status);
  return next.status === status ? update(next) : item;
}

export const useUploadQueueStore = create<UploadQueueState>((set, get) => ({
  items: [],
  activeItemId: null,
  summary: summarizeQueue([]),

  addFiles: (files) =>
    set((state) => withSummary([...state.items, ...files.map(toUploadItem)])),

  removeItem: (id) =>
    set((state) => withSummary(state.items.filter((item) => item.id !== id))),

  startItem: (id) =>
    set((state) => {
      const now = Date.now();
      let started = false;
      const items = state.items.map((item) =>
        item.id === id
          ? applyStatusUpdate(item, 'uploading', (next) => {
              started = true;
              return {
                ...next,
                startedAt: item.startedAt ?? now,
                errorMessage: null,
                speedMbps: 0,
                etaSeconds: null
              };
            })
          : item
      );
      return {
        ...withSummary(items),
        activeItemId: started ? id : state.activeItemId
      };
    }),

  finishActiveItem: (id) =>
    set((state) => ({
      activeItemId: state.activeItemId === id ? null : state.activeItemId
    })),

  updateProgress: (id, progress, uploadedBytes, speedMbps, etaSeconds) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id
          ? {
              ...item,
              progress: Math.max(0, Math.min(100, progress)),
              uploadedBytes,
              speedMbps,
              etaSeconds
            }
          : item
      );
      return withSummary(items);
    }),

  updateRetry: (id, retryCount, message) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id
          ? {
              ...item,
              progress: 0,
              uploadedBytes: 0,
              speedMbps: 0,
              etaSeconds: null,
              retryCount,
              errorMessage: message
            }
          : item
      );
      return withSummary(items);
    }),

  markCompleted: (id) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id
          ? applyStatusUpdate(item, 'completed', (next) => ({
              ...next,
              progress: 100,
              uploadedBytes: item.size,
              speedMbps: 0,
              etaSeconds: 0,
              errorMessage: null,
              completedAt: Date.now()
            }))
          : item
      );
      return withSummary(items);
    }),

  markFailed: (id, message) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id
          ? applyStatusUpdate(item, 'failed', (next) => ({
              ...next,
              speedMbps: 0,
              etaSeconds: null,
              errorMessage: message
            }))
          : item
      );
      return withSummary(items);
    }),

  setItemError: (id, message) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id
          ? {
              ...item,
              errorMessage: message
            }
          : item
      );
      return withSummary(items);
    }),

  pauseItem: (id) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id && item.status === 'uploading' ? setStatus(item, 'paused') : item
      );
      return withSummary(items);
    }),

  resumeItem: (id) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id && item.status === 'paused' ? setStatus(item, 'uploading') : item
      );
      return withSummary(items);
    }),

  cancelItem: (id) => {
    abortUpload(id);
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id
          ? applyStatusUpdate(item, 'cancelled', (next) => ({
              ...next,
              speedMbps: 0,
              etaSeconds: null,
              errorMessage: item.status === 'failed' ? item.errorMessage : null
            }))
          : item
      );
      return withSummary(items);
    });
  },

  cancelAll: () => {
    get().items.forEach((item) => abortUpload(item.id));
    set((state) => {
      const items = state.items.map((item) =>
        ['pending', 'uploading', 'paused'].includes(item.status)
          ? applyStatusUpdate(item, 'cancelled', (next) => ({
              ...next,
              speedMbps: 0,
              etaSeconds: null
            }))
          : item
      );
      return withSummary(items);
    });
  },

  retryItem: (id) =>
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id
          ? applyStatusUpdate(item, 'pending', (next) => ({
              ...next,
              progress: 0,
              uploadedBytes: 0,
              speedMbps: 0,
              etaSeconds: null,
              retryCount: 0,
              errorMessage: null,
              startedAt: null,
              completedAt: null
            }))
          : item
      );
      return withSummary(items);
    }),

  clearCompleted: () =>
    set((state) =>
      withSummary(
        state.items.filter(
          (item) => item.status !== 'completed' && item.status !== 'cancelled'
        )
      )
    )
}));
