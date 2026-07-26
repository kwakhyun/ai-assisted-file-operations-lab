export type UploadStatus =
  | 'pending'
  | 'uploading'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface QueueFileInput {
  file: File;
  relativePath?: string;
}

export interface UploadItem {
  id: string;
  file: File;
  name: string;
  size: number;
  relativePath?: string;
  status: UploadStatus;
  progress: number;
  speedMbps: number;
  etaSeconds: number | null;
  retryCount: number;
  errorMessage: string | null;
  uploadedBytes: number;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
}

export interface UploadApiResponse {
  id: string;
  fileName: string;
  fileSize: number;
  progress: number;
  status: Exclude<UploadStatus, 'cancelled'>;
}
