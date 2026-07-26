import {
  ChunkUploadResponse,
  CompleteUploadResponse,
  InitUploadResponse,
  ServerUploadStatus,
  UploadSession
} from '../types';
import { getChunk } from './chunkModel';

async function parseError(response: Response) {
  try {
    const body = (await response.json()) as { message?: string };
    return body.message || response.statusText;
  } catch {
    return response.statusText;
  }
}

async function ensureOk(response: Response) {
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}

export async function initUpload(session: UploadSession) {
  const response = await fetch('/api/upload/init', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      uploadId: session.uploadId,
      fileName: session.fileName,
      fileSize: session.fileSize,
      chunkSize: session.chunkSize,
      totalChunks: session.totalChunks
    })
  });
  await ensureOk(response);
  return (await response.json()) as InitUploadResponse;
}

export async function getUploadStatus(uploadId: string) {
  const response = await fetch(`/api/upload/status/${uploadId}`);
  await ensureOk(response);
  return (await response.json()) as ServerUploadStatus;
}

export async function uploadChunk(
  session: UploadSession,
  chunkIndex: number,
  file: File,
  signal: AbortSignal
) {
  const chunk = getChunk(session, chunkIndex);
  const formData = new FormData();
  formData.append('uploadId', session.uploadId);
  formData.append('fileName', session.fileName);
  formData.append('fileSize', String(session.fileSize));
  formData.append('chunkSize', String(session.chunkSize));
  formData.append('totalChunks', String(session.totalChunks));
  formData.append('chunkIndex', String(chunk.index));
  formData.append('chunkStart', String(chunk.start));
  formData.append('chunkEnd', String(chunk.end));
  formData.append('chunk', file.slice(chunk.start, chunk.end), `${session.fileName}.part-${chunk.index}`);

  const response = await fetch('/api/upload/chunk', {
    method: 'POST',
    body: formData,
    signal
  });
  await ensureOk(response);
  return (await response.json()) as ChunkUploadResponse;
}

export async function completeUpload(session: UploadSession) {
  const response = await fetch('/api/upload/complete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      uploadId: session.uploadId
    })
  });
  await ensureOk(response);
  return (await response.json()) as CompleteUploadResponse;
}
