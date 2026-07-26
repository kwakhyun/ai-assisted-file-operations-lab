import {
  getBackoffDelayMs,
  getNextPendingItem,
  nextRetryState,
  summarizeQueue,
  transitionUploadStatus
} from '../upload/queueModel';
import { useUploadQueueStore } from '../store/uploadQueueStore';
import type { UploadItem, UploadStatus } from '../types';

function makeItem(id: string, status: UploadStatus, size = 1024): UploadItem {
  return {
    id,
    file: new File([new ArrayBuffer(size)], `${id}.bin`),
    name: `${id}.bin`,
    size,
    relativePath: `${id}.bin`,
    status,
    progress: status === 'completed' ? 100 : 0,
    speedMbps: 0,
    etaSeconds: null,
    retryCount: 0,
    errorMessage: null,
    uploadedBytes: 0,
    createdAt: 1,
    startedAt: null,
    completedAt: null
  };
}

function setStoreItems(items: UploadItem[]) {
  useUploadQueueStore.setState({
    items,
    activeItemId: null,
    summary: summarizeQueue(items)
  });
}

function getStoreItem(id: string) {
  return useUploadQueueStore.getState().items.find((item) => item.id === id);
}

afterEach(() => {
  setStoreItems([]);
});

describe('queue model', () => {
  it('selects only the first pending item so uploads stay sequential', () => {
    const items = [
      makeItem('a', 'completed'),
      makeItem('b', 'pending'),
      makeItem('c', 'pending')
    ];

    expect(getNextPendingItem(items)?.id).toBe('b');
  });

  it('moves to the next pending file after the previous item completes', () => {
    const items = [
      makeItem('a', 'completed'),
      makeItem('b', 'completed'),
      makeItem('c', 'pending')
    ];

    expect(getNextPendingItem(items)?.id).toBe('c');
  });

  it('keeps pause, resume, and cancel transitions inside allowed statuses', () => {
    expect(transitionUploadStatus('uploading', 'paused')).toBe('paused');
    expect(transitionUploadStatus('paused', 'uploading')).toBe('uploading');
    expect(transitionUploadStatus('pending', 'cancelled')).toBe('cancelled');
    expect(transitionUploadStatus('completed', 'uploading')).toBe('completed');
  });

  it('calculates exponential backoff as 1s, 2s, and 4s', () => {
    expect(getBackoffDelayMs(1)).toBe(1000);
    expect(getBackoffDelayMs(2)).toBe(2000);
    expect(getBackoffDelayMs(3)).toBe(4000);
  });

  it('stops automatic retry after three retry attempts', () => {
    expect(nextRetryState(0)).toMatchObject({ shouldRetry: true, retryCount: 1 });
    expect(nextRetryState(2)).toMatchObject({ shouldRetry: true, retryCount: 3 });
    expect(nextRetryState(3)).toEqual({ shouldRetry: false, retryCount: 3 });
  });

  it('summarizes active, completed, failed, and total bytes', () => {
    const summary = summarizeQueue([
      makeItem('a', 'uploading', 100),
      makeItem('b', 'paused', 200),
      makeItem('c', 'completed', 300),
      makeItem('d', 'failed', 400)
    ]);

    expect(summary).toEqual({
      totalCount: 4,
      completedCount: 1,
      failedCount: 1,
      activeCount: 2,
      totalBytes: 1000
    });
  });
});

describe('upload queue store transitions', () => {
  it('uses the shared transition rules for pause, resume, and complete actions', () => {
    setStoreItems([makeItem('a', 'uploading')]);

    useUploadQueueStore.getState().pauseItem('a');
    expect(getStoreItem('a')?.status).toBe('paused');

    useUploadQueueStore.getState().markCompleted('a');
    expect(getStoreItem('a')?.status).toBe('paused');

    useUploadQueueStore.getState().resumeItem('a');
    expect(getStoreItem('a')?.status).toBe('uploading');

    useUploadQueueStore.getState().markCompleted('a');
    expect(getStoreItem('a')?.status).toBe('completed');
  });

  it('does not restart completed items when startItem is called again', () => {
    setStoreItems([makeItem('done', 'completed')]);

    useUploadQueueStore.getState().startItem('done');

    expect(getStoreItem('done')?.status).toBe('completed');
    expect(useUploadQueueStore.getState().activeItemId).toBeNull();
  });

  it('keeps a paused item paused when retry metadata is updated', () => {
    setStoreItems([makeItem('paused', 'paused')]);

    useUploadQueueStore.getState().updateRetry('paused', 1, 'retry scheduled');

    expect(getStoreItem('paused')?.status).toBe('paused');
    expect(getStoreItem('paused')?.retryCount).toBe(1);
  });

  it('keeps failed items out of bulk cancel while allowing manual retry', () => {
    setStoreItems([makeItem('pending', 'pending'), makeItem('failed', 'failed')]);

    useUploadQueueStore.getState().cancelAll();

    expect(getStoreItem('pending')?.status).toBe('cancelled');
    expect(getStoreItem('failed')?.status).toBe('failed');

    useUploadQueueStore.getState().retryItem('failed');
    expect(getStoreItem('failed')?.status).toBe('pending');
  });
});
