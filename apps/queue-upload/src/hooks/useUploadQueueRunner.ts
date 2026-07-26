import { useEffect, useRef } from 'react';
import { getBackoffDelayMs, getNextPendingItem, MAX_RETRY_COUNT } from '../upload/queueModel';
import { uploadFile } from '../upload/uploadApi';
import {
  registerUploadController,
  unregisterUploadController
} from '../upload/uploadRuntime';
import { useUploadQueueStore } from '../store/uploadQueueStore';

const MB = 1024 * 1024;
const TICK_MS = 200;

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function getItem(id: string) {
  return useUploadQueueStore.getState().items.find((item) => item.id === id);
}

function isStopped(id: string) {
  const status = getItem(id)?.status;
  return status === 'cancelled' || status === 'failed' || status === 'completed';
}

async function waitForActiveUpload(id: string, controller: AbortController, ms: number) {
  let remaining = ms;

  while (remaining > 0) {
    if (controller.signal.aborted || isStopped(id)) {
      throw new DOMException('Upload was cancelled', 'AbortError');
    }

    const item = getItem(id);
    if (item?.status === 'paused') {
      await sleep(TICK_MS);
      continue;
    }

    const slice = Math.min(TICK_MS, remaining);
    await sleep(slice);
    remaining -= slice;
  }
}

async function simulateProgress(id: string, controller: AbortController) {
  const item = getItem(id);
  if (!item) {
    throw new Error('Upload item not found');
  }

  const estimatedMs = Math.max(800, (item.size / MB || 0.1) * randomBetween(100, 200));
  let activeMs = 0;
  let previousBytes = 0;
  let previousTime = performance.now();
  let progress = 0;

  while (activeMs < estimatedMs && progress < 96) {
    await waitForActiveUpload(id, controller, TICK_MS);
    activeMs += TICK_MS;

    const current = getItem(id);
    if (!current || current.status !== 'uploading') {
      continue;
    }

    const baseProgressStep = (TICK_MS / estimatedMs) * 96;
    const speedJitter = randomBetween(0.65, 1.45);
    const minimumProgress = Math.min(92, (activeMs / estimatedMs) * 72);
    progress = Math.min(96, Math.max(minimumProgress, progress + baseProgressStep * speedJitter));
    const uploadedBytes = Math.min(current.size, current.size * (progress / 100));
    const now = performance.now();
    const elapsedSeconds = Math.max((now - previousTime) / 1000, 0.001);
    const deltaBytes = Math.max(uploadedBytes - previousBytes, 0);
    const speedMbps = deltaBytes / MB / elapsedSeconds;
    const remainingMb = Math.max(current.size - uploadedBytes, 0) / MB;
    const etaSeconds = speedMbps > 0 ? remainingMb / speedMbps : null;

    useUploadQueueStore
      .getState()
      .updateProgress(id, progress, uploadedBytes, speedMbps, etaSeconds);

    previousBytes = uploadedBytes;
    previousTime = now;
  }

  const latest = getItem(id);
  if (latest?.status === 'uploading') {
    useUploadQueueStore.getState().updateProgress(id, 98, latest.size * 0.98, 0, null);
  }
}

async function waitForRetry(id: string, controller: AbortController, retryCount: number) {
  await waitForActiveUpload(id, controller, getBackoffDelayMs(retryCount));
}

async function waitUntilUploadCanComplete(id: string, controller: AbortController) {
  while (true) {
    if (controller.signal.aborted || isStopped(id)) {
      return false;
    }

    const item = getItem(id);
    if (!item) {
      return false;
    }

    if (item.status === 'uploading') {
      return true;
    }

    if (item.status !== 'paused') {
      return false;
    }

    await sleep(TICK_MS);
  }
}

async function runUpload(id: string) {
  const store = useUploadQueueStore.getState();
  store.startItem(id);

  while (true) {
    const item = getItem(id);
    if (!item || item.status === 'cancelled') {
      return;
    }

    const controller = new AbortController();
    registerUploadController(id, controller);

    try {
      await simulateProgress(id, controller);
      const latest = getItem(id);
      if (!latest || latest.status === 'cancelled') {
        return;
      }

      await uploadFile(latest, controller.signal);
      const canComplete = await waitUntilUploadCanComplete(id, controller);
      if (canComplete) {
        useUploadQueueStore.getState().markCompleted(id);
      }
      return;
    } catch (error) {
      const latest = getItem(id);
      if (!latest || latest.status === 'cancelled' || controller.signal.aborted) {
        return;
      }

      if (latest.retryCount >= MAX_RETRY_COUNT) {
        useUploadQueueStore
          .getState()
          .markFailed(id, error instanceof Error ? error.message : 'Upload failed');
        return;
      }

      const nextRetry = latest.retryCount + 1;
      useUploadQueueStore
        .getState()
        .updateRetry(
          id,
          nextRetry,
          `네트워크 오류: ${getBackoffDelayMs(nextRetry) / 1000}s 후 재시도`
        );
      await waitForRetry(id, controller, nextRetry);
    } finally {
      unregisterUploadController(id, controller);
    }
  }
}

export function useUploadQueueRunner() {
  const items = useUploadQueueStore((state) => state.items);
  const activeItemId = useUploadQueueStore((state) => state.activeItemId);
  const runnerRef = useRef<string | null>(null);

  useEffect(() => {
    if (runnerRef.current || activeItemId) {
      return;
    }

    const next = getNextPendingItem(useUploadQueueStore.getState().items);
    if (!next) {
      return;
    }

    runnerRef.current = next.id;
    void runUpload(next.id).finally(() => {
      useUploadQueueStore.getState().finishActiveItem(next.id);
      runnerRef.current = null;
    });
  }, [items, activeItemId]);
}
