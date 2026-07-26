import { useState } from 'react';
import { Ban, Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import styles from './UploadQueue.module.css';
import type { UploadItem } from '../types';
import { useUploadQueueStore } from '../store/uploadQueueStore';
import { cancelUpload, pauseUpload, resumeUpload } from '../upload/uploadApi';
import { formatBytes, formatDuration, formatSpeed } from '../utils/format';

const statusLabels: Record<UploadItem['status'], string> = {
  pending: '대기',
  uploading: '업로드 중',
  paused: '일시정지',
  completed: '완료',
  failed: '실패',
  cancelled: '취소됨'
};

function statusClass(status: UploadItem['status']) {
  return `${styles.status} ${styles[status]}`;
}

function toErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '요청 처리 중 오류가 발생했습니다.';
}

export function UploadQueue() {
  const [pendingControlIds, setPendingControlIds] = useState<Set<string>>(() => new Set());
  const items = useUploadQueueStore((state) => state.items);
  const pauseItem = useUploadQueueStore((state) => state.pauseItem);
  const resumeItem = useUploadQueueStore((state) => state.resumeItem);
  const cancelItem = useUploadQueueStore((state) => state.cancelItem);
  const retryItem = useUploadQueueStore((state) => state.retryItem);
  const removeItem = useUploadQueueStore((state) => state.removeItem);
  const setItemError = useUploadQueueStore((state) => state.setItemError);

  const setControlPending = (id: string, pending: boolean) => {
    setPendingControlIds((current) => {
      const next = new Set(current);
      if (pending) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const handlePause = async (id: string) => {
    setControlPending(id, true);
    pauseItem(id);
    try {
      await pauseUpload(id);
    } catch (error) {
      resumeItem(id);
      setItemError(id, `일시정지 API 실패: ${toErrorMessage(error)}`);
    } finally {
      setControlPending(id, false);
    }
  };

  const handleResume = async (id: string) => {
    setControlPending(id, true);
    try {
      await resumeUpload(id);
      resumeItem(id);
    } catch (error) {
      setItemError(id, `재개 API 실패: ${toErrorMessage(error)}`);
    } finally {
      setControlPending(id, false);
    }
  };

  const handleCancel = async (id: string) => {
    setControlPending(id, true);
    cancelItem(id);
    try {
      await cancelUpload(id);
    } catch (error) {
      setItemError(id, `취소 API 실패: ${toErrorMessage(error)}`);
    } finally {
      setControlPending(id, false);
    }
  };

  if (items.length === 0) {
    return (
      <section className={styles.empty}>
        <strong>대기열이 비어 있습니다.</strong>
        <span>파일을 추가하면 순차 업로드가 자동으로 시작됩니다.</span>
      </section>
    );
  }

  return (
    <section className={styles.queue} aria-label="업로드 대기열">
      <div className={styles.queueHeader}>
        <span>파일</span>
        <span>상태</span>
        <span>진행률</span>
        <span>속도 / 예상 시간</span>
        <span>작업</span>
      </div>

      {items.map((item) => {
        const controlPending = pendingControlIds.has(item.id);

        return (
          <article key={item.id} className={styles.row}>
            <div className={styles.fileCell}>
              <strong title={item.relativePath ?? item.name}>{item.name}</strong>
              <span>
                {formatBytes(item.size)}
                {item.relativePath && item.relativePath !== item.name
                  ? ` · ${item.relativePath}`
                  : ''}
              </span>
            </div>

            <div className={styles.statusCell}>
              <span className={statusClass(item.status)}>{statusLabels[item.status]}</span>
              {item.retryCount > 0 && <small>재시도 {item.retryCount}/3</small>}
              {item.errorMessage && <small className={styles.error}>{item.errorMessage}</small>}
            </div>

            <div className={styles.progressCell}>
              <div
                className={styles.progressBar}
                role="progressbar"
                aria-label={`${item.name} 업로드 진행률`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(item.progress)}
              >
                <span style={{ width: `${item.progress}%` }} />
              </div>
              <span>{Math.round(item.progress)}%</span>
            </div>

            <div className={styles.metricCell}>
              <span>{formatSpeed(item.speedMbps)}</span>
              <small>{formatDuration(item.etaSeconds)}</small>
            </div>

            <div className={styles.actions}>
              {item.status === 'uploading' && (
                <button
                  type="button"
                  title="일시정지"
                  aria-label={`${item.name} 일시정지`}
                  disabled={controlPending}
                  onClick={() => void handlePause(item.id)}
                >
                  <Pause size={16} aria-hidden />
                </button>
              )}
              {item.status === 'paused' && (
                <button
                  type="button"
                  title="재개"
                  aria-label={`${item.name} 재개`}
                  disabled={controlPending}
                  onClick={() => void handleResume(item.id)}
                >
                  <Play size={16} aria-hidden />
                </button>
              )}
              {item.status === 'failed' && (
                <button
                  type="button"
                  title="재시도"
                  aria-label={`${item.name} 재시도`}
                  disabled={controlPending}
                  onClick={() => retryItem(item.id)}
                >
                  <RotateCcw size={16} aria-hidden />
                </button>
              )}
              {['pending', 'uploading', 'paused', 'failed'].includes(item.status) && (
                <button
                  type="button"
                  title="취소"
                  aria-label={`${item.name} 취소`}
                  disabled={controlPending}
                  onClick={() => void handleCancel(item.id)}
                >
                  <Ban size={16} aria-hidden />
                </button>
              )}
              {['completed', 'cancelled', 'failed'].includes(item.status) && (
                <button
                  type="button"
                  title="목록에서 제거"
                  aria-label={`${item.name} 목록에서 제거`}
                  disabled={controlPending}
                  onClick={() => removeItem(item.id)}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
