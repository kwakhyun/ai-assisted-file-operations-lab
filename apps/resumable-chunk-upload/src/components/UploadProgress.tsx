import { AlertTriangle, CheckCircle2, Pause, Play, RefreshCcw, RotateCcw, Trash2 } from 'lucide-react';
import type { UploadSession } from '../types';
import { formatPercent } from '../utils/format';

interface UploadProgressProps {
  session: UploadSession | null;
  failedChunks: number;
  canUpload: boolean;
  disabled: boolean;
  message: string | null;
  onStart: () => void;
  onPause: () => void;
  onRetryFailed: () => void;
  onReset: () => void;
  onClearPersisted: () => void;
}

export function UploadProgress({
  session,
  failedChunks,
  canUpload,
  disabled,
  message,
  onStart,
  onPause,
  onRetryFailed,
  onReset,
  onClearPersisted
}: UploadProgressProps) {
  return (
    <section className="progressPanel">
      <div className="progressHeader">
        <div>
          <strong>{session ? formatPercent(session.progress) : '0.0%'}</strong>
          <span>{session?.status ?? 'idle'}</span>
        </div>
        <div className="controlGroup">
          {canUpload && (
            <button type="button" disabled={disabled} onClick={onStart}>
              <Play size={16} aria-hidden />
              시작/재개
            </button>
          )}
          {session?.status === 'uploading' && (
            <button type="button" disabled={disabled} onClick={onPause}>
              <Pause size={16} aria-hidden />
              일시정지
            </button>
          )}
          {failedChunks > 0 && (
            <button type="button" disabled={disabled} onClick={onRetryFailed}>
              <RotateCcw size={16} aria-hidden />
              실패 재시도
            </button>
          )}
          <button type="button" disabled={disabled} onClick={onReset}>
            <RefreshCcw size={16} aria-hidden />
            세션 리셋
          </button>
          <button type="button" className="danger" disabled={disabled} onClick={onClearPersisted}>
            <Trash2 size={16} aria-hidden />
            저장 상태 삭제
          </button>
        </div>
      </div>
      <div
        className="progressBar"
        role="progressbar"
        aria-label="전체 업로드 진행률"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(session?.progress ?? 0)}
      >
        <span style={{ width: `${session?.progress ?? 0}%` }} />
      </div>
      {message && (
        <p className="message">
          <AlertTriangle size={16} aria-hidden />
          {message}
        </p>
      )}
      {session?.status === 'completed' && (
        <p className="message success">
          <CheckCircle2 size={16} aria-hidden />
          Complete API 호출까지 완료했습니다.
        </p>
      )}
    </section>
  );
}
