export type SessionStatus = 'idle' | 'ready' | 'uploading' | 'paused' | 'completed' | 'failed';
export type ChunkStatus = 'pending' | 'uploading' | 'uploaded' | 'retrying' | 'failed';
export type SourceKind = 'mock' | 'file';

export interface ChunkState {
  index: number;
  start: number;
  end: number;
  size: number;
  status: ChunkStatus;
  retryCount: number;
  errorMessage: string | null;
  uploadedAt: number | null;
}

export interface UploadSession {
  uploadId: string;
  fileName: string;
  fileSize: number;
  chunkSize: number;
  totalChunks: number;
  status: SessionStatus;
  progress: number;
  uploadedBytes: number;
  sourceKind: SourceKind;
  mockSizeMB: number | null;
  chunks: ChunkState[];
  createdAt: number;
  updatedAt: number;
  restored: boolean;
  serverUploadedChunks: number;
  activeChunkCount: number;
  speedMbps: number;
  errorSimulation: boolean;
  message: string | null;
}

export interface ServerUploadStatus {
  uploadId: string;
  fileName: string;
  fileSize: number;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: number[];
  completed: boolean;
  updatedAt: number;
}

export interface InitUploadResponse extends ServerUploadStatus {}

export interface ChunkUploadResponse {
  success: boolean;
  uploadId: string;
  chunkIndex: number;
}

export interface CompleteUploadResponse {
  success: boolean;
  uploadId: string;
  completed: boolean;
}

export interface PersistedUploadSession {
  uploadId: string;
  fileName: string;
  fileSize: number;
  chunkSize: number;
  totalChunks: number;
  sourceKind: SourceKind;
  mockSizeMB: number | null;
  chunks: ChunkState[];
  status: SessionStatus;
  createdAt: number;
  updatedAt: number;
}
