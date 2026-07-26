import { delay, http, HttpResponse } from 'msw';
import { ERROR_SIMULATION_KEY } from '../upload/storage';

interface MockUploadState {
  uploadId: string;
  fileName: string;
  fileSize: number;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: Record<string, { uploaded: true; timestamp: number; size: number }>;
  completed: boolean;
  updatedAt: number;
}

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function storageKey(uploadId: string) {
  return `upload_${uploadId}`;
}

function readState(uploadId: string): MockUploadState | null {
  const raw = localStorage.getItem(storageKey(uploadId));
  return raw ? (JSON.parse(raw) as MockUploadState) : null;
}

function writeState(state: MockUploadState) {
  localStorage.setItem(storageKey(state.uploadId), JSON.stringify({ ...state, updatedAt: Date.now() }));
}

function toStatus(state: MockUploadState) {
  return {
    uploadId: state.uploadId,
    fileName: state.fileName,
    fileSize: state.fileSize,
    chunkSize: state.chunkSize,
    totalChunks: state.totalChunks,
    uploadedChunks: Object.keys(state.uploadedChunks).map(Number).sort((a, b) => a - b),
    completed: state.completed,
    updatedAt: state.updatedAt
  };
}

function shouldSimulateError() {
  return localStorage.getItem(ERROR_SIMULATION_KEY) === 'true' && Math.random() < 0.15;
}

export const handlers = [
  http.post('/api/upload/init', async ({ request }) => {
    const body = (await request.json()) as {
      uploadId: string;
      fileName: string;
      fileSize: number;
      chunkSize: number;
      totalChunks: number;
    };

    const existing = readState(body.uploadId);
    if (existing) {
      return HttpResponse.json(toStatus(existing));
    }

    const state: MockUploadState = {
      uploadId: body.uploadId,
      fileName: body.fileName,
      fileSize: body.fileSize,
      chunkSize: body.chunkSize,
      totalChunks: body.totalChunks,
      uploadedChunks: {},
      completed: false,
      updatedAt: Date.now()
    };
    writeState(state);
    return HttpResponse.json(toStatus(state));
  }),

  http.post('/api/upload/chunk', async ({ request }) => {
    const formData = await request.formData();
    const uploadId = String(formData.get('uploadId'));
    const chunkIndex = String(formData.get('chunkIndex'));
    const totalChunks = Number(formData.get('totalChunks'));
    const fileSize = Number(formData.get('fileSize'));
    const chunkSize = Number(formData.get('chunkSize'));
    const fileName = String(formData.get('fileName'));
    const chunk = formData.get('chunk');

    await delay(Math.round(randomBetween(100, 500)));

    if (shouldSimulateError()) {
      return HttpResponse.json({ message: 'Simulated chunk network error' }, { status: 503 });
    }

    const state = readState(uploadId) ?? {
      uploadId,
      fileName,
      fileSize,
      chunkSize,
      totalChunks,
      uploadedChunks: {},
      completed: false,
      updatedAt: Date.now()
    };

    state.uploadedChunks[chunkIndex] = {
      uploaded: true,
      timestamp: Date.now(),
      size: chunk instanceof File ? chunk.size : 0
    };
    writeState(state);

    return HttpResponse.json({
      success: true,
      uploadId,
      chunkIndex: Number(chunkIndex)
    });
  }),

  http.get('/api/upload/status/:uploadId', ({ params }) => {
    const uploadId = String(params.uploadId);
    const state = readState(uploadId);

    if (!state) {
      return HttpResponse.json(
        {
          uploadId,
          fileName: '',
          fileSize: 0,
          chunkSize: 0,
          totalChunks: 0,
          uploadedChunks: [],
          completed: false,
          updatedAt: Date.now()
        },
        { status: 200 }
      );
    }

    return HttpResponse.json(toStatus(state));
  }),

  http.post('/api/upload/complete', async ({ request }) => {
    const body = (await request.json()) as { uploadId: string };
    const state = readState(body.uploadId);

    if (!state) {
      return HttpResponse.json({ message: 'upload not found' }, { status: 404 });
    }

    const uploadedCount = Object.keys(state.uploadedChunks).length;
    if (uploadedCount !== state.totalChunks) {
      return HttpResponse.json(
        { message: `missing chunks: ${state.totalChunks - uploadedCount}` },
        { status: 409 }
      );
    }

    state.completed = true;
    writeState(state);
    return HttpResponse.json({
      success: true,
      uploadId: state.uploadId,
      completed: true
    });
  })
];
