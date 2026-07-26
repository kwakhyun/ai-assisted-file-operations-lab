import { UploadCloud } from 'lucide-react';
import styles from './App.module.css';
import { SummaryBar } from './components/SummaryBar';
import { UploadDropzone } from './components/UploadDropzone';
import { UploadQueue } from './components/UploadQueue';
import { useUploadQueueRunner } from './hooks/useUploadQueueRunner';
import { useUploadQueueStore } from './store/uploadQueueStore';
import { cancelUpload } from './upload/uploadApi';
import { createMockFile } from './utils/mockFiles';

const cancellableStatuses = ['pending', 'uploading', 'paused'] as const;

function toErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '요청 처리 중 오류가 발생했습니다.';
}

export function App() {
  useUploadQueueRunner();

  const items = useUploadQueueStore((state) => state.items);
  const addFiles = useUploadQueueStore((state) => state.addFiles);
  const clearCompleted = useUploadQueueStore((state) => state.clearCompleted);
  const cancelAll = useUploadQueueStore((state) => state.cancelAll);
  const setItemError = useUploadQueueStore((state) => state.setItemError);

  const addMockFile = (sizeMB: number) => {
    const file = createMockFile(sizeMB, `mock-${sizeMB}mb-${Date.now()}.bin`);
    addFiles([{ file, relativePath: file.name }]);
  };

  const handleCancelAll = () => {
    const ids = items
      .filter((item) => cancellableStatuses.includes(item.status as (typeof cancellableStatuses)[number]))
      .map((item) => item.id);

    cancelAll();

    ids.forEach((id) => {
      void cancelUpload(id).catch((error) => {
        setItemError(id, `전체 취소 API 실패: ${toErrorMessage(error)}`);
      });
    });
  };

  return (
    <main className={styles.page}>
      <section className={styles.shell}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Queue Engine</p>
            <h1>순차 멀티 파일 업로드</h1>
          </div>
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => addMockFile(10)}
            >
              10MB mock
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => addMockFile(50)}
            >
              50MB mock
            </button>
            <button type="button" className={styles.secondaryButton} onClick={clearCompleted}>
              완료 정리
            </button>
            <button type="button" className={styles.dangerButton} onClick={handleCancelAll}>
              전체 취소
            </button>
          </div>
        </header>

        <UploadDropzone />

        <section className={styles.statusBand} aria-label="업로드 상태 요약">
          <div className={styles.statusIcon}>
            <UploadCloud size={22} aria-hidden />
          </div>
          <SummaryBar />
        </section>

        <UploadQueue />
      </section>
    </main>
  );
}
