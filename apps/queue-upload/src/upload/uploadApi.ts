import { UploadApiResponse, UploadItem } from '../types';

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

export async function uploadFile(item: UploadItem, signal: AbortSignal) {
  const formData = new FormData();
  formData.append('clientId', item.id);
  formData.append('file', item.file, item.name);

  const response = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
    signal
  });

  await ensureOk(response);

  return (await response.json()) as UploadApiResponse;
}

export async function cancelUpload(id: string) {
  const response = await fetch(`/api/upload/${id}`, {
    method: 'DELETE'
  });

  await ensureOk(response);
}

export async function pauseUpload(id: string) {
  const response = await fetch(`/api/upload/${id}/pause`, {
    method: 'POST'
  });

  await ensureOk(response);
}

export async function resumeUpload(id: string) {
  const response = await fetch(`/api/upload/${id}/resume`, {
    method: 'POST'
  });

  await ensureOk(response);
}
