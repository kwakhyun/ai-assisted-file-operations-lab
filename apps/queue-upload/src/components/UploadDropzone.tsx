import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { FileUp, FolderUp } from 'lucide-react';
import styles from './UploadDropzone.module.css';
import { useUploadQueueStore } from '../store/uploadQueueStore';
import { filesFromDataTransfer, filesFromFileList } from '../utils/fileSources';

export function UploadDropzone() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const addFiles = useUploadQueueStore((state) => state.addFiles);

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles(filesFromFileList(event.target.files));
    event.target.value = '';
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = await filesFromDataTransfer(event.dataTransfer);
    addFiles(files);
  };

  return (
    <section
      className={`${styles.dropzone} ${isDragging ? styles.dragging : ''}`}
      onDragEnter={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        className={styles.hiddenInput}
        type="file"
        multiple
        onChange={handleFileInput}
      />
      <input
        ref={folderInputRef}
        className={styles.hiddenInput}
        type="file"
        multiple
        webkitdirectory=""
        directory=""
        onChange={handleFileInput}
      />

      <div className={styles.copy}>
        <strong>파일 또는 폴더를 여기에 놓으세요</strong>
        <span>여러 파일, 폴더 선택, 드래그앤드롭을 모두 지원합니다.</span>
      </div>

      <div className={styles.actions}>
        <button type="button" onClick={() => fileInputRef.current?.click()}>
          <FileUp size={18} aria-hidden />
          파일 선택
        </button>
        <button type="button" onClick={() => folderInputRef.current?.click()}>
          <FolderUp size={18} aria-hidden />
          폴더 선택
        </button>
      </div>
    </section>
  );
}
