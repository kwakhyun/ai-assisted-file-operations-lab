import type { UploadSession } from '../types';
import { formatBytes, formatSpeed } from '../utils/format';
import { Metric } from './Metric';

interface UploadSummaryProps {
  session: UploadSession | null;
  activeChunks: number;
  maxConcurrentChunks: number;
  failedChunks: number;
}

function uploadedCount(session: UploadSession | null) {
  return session?.chunks.filter((chunk) => chunk.status === 'uploaded').length ?? 0;
}

export function UploadSummary({
  session,
  activeChunks,
  maxConcurrentChunks,
  failedChunks
}: UploadSummaryProps) {
  return (
    <section className="summaryGrid" aria-label="업로드 요약">
      <Metric label="파일" value={session?.fileName ?? '-'} />
      <Metric label="전체 크기" value={session ? formatBytes(session.fileSize) : '-'} />
      <Metric
        label="청크"
        value={session ? `${uploadedCount(session)} / ${session.totalChunks}` : '-'}
      />
      <Metric label="동시 업로드" value={`${activeChunks} / ${maxConcurrentChunks}`} />
      <Metric label="속도" value={session ? formatSpeed(session.speedMbps) : '-'} />
      <Metric label="실패 청크" value={String(failedChunks)} />
    </section>
  );
}
