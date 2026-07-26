import styles from './SummaryBar.module.css';
import { useUploadQueueStore } from '../store/uploadQueueStore';
import { formatBytes } from '../utils/format';

export function SummaryBar() {
  const summary = useUploadQueueStore((state) => state.summary);

  return (
    <div className={styles.summary}>
      <div>
        <span>총 파일</span>
        <strong>{summary.totalCount}</strong>
      </div>
      <div>
        <span>업로드 완료</span>
        <strong>{summary.completedCount}</strong>
      </div>
      <div>
        <span>진행 중</span>
        <strong>{summary.activeCount}</strong>
      </div>
      <div>
        <span>실패</span>
        <strong>{summary.failedCount}</strong>
      </div>
      <div>
        <span>전체 크기</span>
        <strong>{formatBytes(summary.totalBytes)}</strong>
      </div>
    </div>
  );
}
