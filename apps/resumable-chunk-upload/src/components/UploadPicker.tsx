import type { ChangeEvent } from 'react';
import { FileUp } from 'lucide-react';

interface UploadPickerProps {
  disabled: boolean;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onMockFile: (sizeMB: number) => void;
}

const MOCK_FILE_SIZES_MB = [50, 100, 200];

export function UploadPicker({ disabled, onFileChange, onMockFile }: UploadPickerProps) {
  return (
    <section className="dropPanel">
      <div>
        <strong>대용량 파일을 선택하거나 mock 파일로 테스트하세요</strong>
        <span>5MB 청크, 최대 3개 병렬 업로드, 새로고침 후 복구를 검증합니다.</span>
      </div>
      <div className="actions">
        <label className={`fileButton ${disabled ? 'disabled' : ''}`}>
          <FileUp size={17} aria-hidden />
          파일 선택
          <input type="file" disabled={disabled} onChange={onFileChange} />
        </label>
        {MOCK_FILE_SIZES_MB.map((sizeMB) => (
          <button
            key={sizeMB}
            type="button"
            disabled={disabled}
            onClick={() => onMockFile(sizeMB)}
          >
            {sizeMB}MB mock
          </button>
        ))}
      </div>
    </section>
  );
}
