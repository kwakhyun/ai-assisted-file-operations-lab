import { UploadItem, UploadStatus } from '../types';

export const MAX_RETRY_COUNT = 3;

export function getBackoffDelayMs(retryAttempt: number) {
  return 1000 * 2 ** Math.max(0, retryAttempt - 1);
}

export function canRetry(retryCount: number) {
  return retryCount < MAX_RETRY_COUNT;
}

export function getNextPendingItem(items: UploadItem[]) {
  return items.find((item) => item.status === 'pending');
}

export function summarizeQueue(items: UploadItem[]) {
  return {
    totalCount: items.length,
    completedCount: items.filter((item) => item.status === 'completed').length,
    failedCount: items.filter((item) => item.status === 'failed').length,
    activeCount: items.filter((item) => item.status === 'uploading' || item.status === 'paused')
      .length,
    totalBytes: items.reduce((total, item) => total + item.size, 0)
  };
}

export function transitionUploadStatus(
  current: UploadStatus,
  next: UploadStatus
): UploadStatus {
  const allowed: Record<UploadStatus, UploadStatus[]> = {
    pending: ['uploading', 'cancelled'],
    uploading: ['paused', 'completed', 'failed', 'cancelled'],
    paused: ['uploading', 'cancelled'],
    completed: [],
    failed: ['pending', 'cancelled'],
    cancelled: []
  };

  return allowed[current].includes(next) ? next : current;
}

export function nextRetryState(retryCount: number) {
  if (!canRetry(retryCount)) {
    return {
      shouldRetry: false,
      retryCount
    };
  }

  return {
    shouldRetry: true,
    retryCount: retryCount + 1,
    delayMs: getBackoffDelayMs(retryCount + 1)
  };
}
