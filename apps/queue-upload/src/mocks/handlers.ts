import { delay, http, HttpResponse } from 'msw';
import { UploadApiResponse } from '../types';

const uploads = new Map<string, UploadApiResponse>();
const MB = 1024 * 1024;
const STATUS_CHECK_INTERVAL_MS = 100;

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function getMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Mock upload failed';
}

function upsertUpload(id: string, patch: Partial<UploadApiResponse>) {
  const current = uploads.get(id) ?? {
    id,
    fileName: '',
    fileSize: 0,
    progress: 0,
    status: 'pending' as const
  };
  const next = { ...current, ...patch };
  uploads.set(id, next);
  return next;
}

async function waitUntilResumedOrCancelled(id: string) {
  while (uploads.get(id)?.status === 'paused') {
    await delay(STATUS_CHECK_INTERVAL_MS);
  }

  return uploads.has(id);
}

async function simulateUploadDelay(id: string, sizeMB: number) {
  let uploadedMB = 0;

  while (uploadedMB < sizeMB) {
    if (!uploads.has(id)) {
      return false;
    }

    if (uploads.get(id)?.status === 'paused') {
      const canContinue = await waitUntilResumedOrCancelled(id);
      if (!canContinue) {
        return false;
      }
      continue;
    }

    const segmentMB = Math.min(1, sizeMB - uploadedMB);
    await delay(Math.round(segmentMB * randomBetween(100, 200)));
    uploadedMB += segmentMB;

    if (!uploads.has(id)) {
      return false;
    }

    upsertUpload(id, {
      progress: Math.min(99, Math.round((uploadedMB / sizeMB) * 99))
    });
  }

  return true;
}

export const handlers = [
  http.post('/api/upload', async ({ request }) => {
    try {
      const formData = await request.formData();
      const file = formData.get('file');
      const clientId = formData.get('clientId')?.toString() ?? crypto.randomUUID();

      if (!(file instanceof File)) {
        return HttpResponse.json({ message: 'file is required' }, { status: 400 });
      }

      upsertUpload(clientId, {
        fileName: file.name,
        fileSize: file.size,
        progress: 0,
        status: 'uploading'
      });

      const sizeMB = Math.max(file.size / MB, 0.1);
      const uploadActive = await simulateUploadDelay(clientId, sizeMB);

      if (!uploadActive) {
        return HttpResponse.json({ message: 'Upload was cancelled' }, { status: 409 });
      }

      if (Math.random() < 0.1) {
        upsertUpload(clientId, { status: 'failed' });
        return HttpResponse.json(
          { message: 'Simulated network error from MSW' },
          { status: 503 }
        );
      }

      const response = upsertUpload(clientId, {
        fileName: file.name,
        fileSize: file.size,
        progress: 100,
        status: 'completed'
      });
      return HttpResponse.json(response);
    } catch (error) {
      return HttpResponse.json({ message: getMessage(error) }, { status: 500 });
    }
  }),

  http.delete('/api/upload/:id', ({ params }) => {
    uploads.delete(String(params.id));
    return HttpResponse.json({ success: true });
  }),

  http.post('/api/upload/:id/pause', ({ params }) => {
    const id = String(params.id);
    upsertUpload(id, { status: 'paused' });
    return HttpResponse.json({ success: true, status: 'paused' });
  }),

  http.post('/api/upload/:id/resume', ({ params }) => {
    const id = String(params.id);
    upsertUpload(id, { status: 'uploading' });
    return HttpResponse.json({ success: true, status: 'uploading' });
  })
];
