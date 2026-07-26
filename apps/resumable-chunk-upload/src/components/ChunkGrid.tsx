import { DatabaseZap, UploadCloud } from 'lucide-react';
import type { UploadSession } from '../types';
import { formatBytes } from '../utils/format';

interface ChunkGridProps {
  session: UploadSession | null;
  maxChunkRetries: number;
}

export function ChunkGrid({ session, maxChunkRetries }: ChunkGridProps) {
  return (
    <section className="chunkPanel">
      <div className="chunkHeader">
        <UploadCloud size={18} aria-hidden />
        <strong>Chunk Status</strong>
        {session?.restored && <span>복원된 업로드 · 서버 청크 {session.serverUploadedChunks}개</span>}
      </div>
      <div className="chunkGrid">
        {session?.chunks.map((chunk) => (
          <article key={chunk.index} className={`chunkCard ${chunk.status}`}>
            <div>
              <strong>#{chunk.index + 1}</strong>
              <span>{formatBytes(chunk.size)}</span>
            </div>
            <em>{chunk.status}</em>
            <small>
              retry {chunk.retryCount}/{maxChunkRetries}
              {chunk.errorMessage ? ` · ${chunk.errorMessage}` : ''}
            </small>
          </article>
        )) ?? (
          <div className="emptyState">
            <DatabaseZap size={28} aria-hidden />
            <strong>업로드 세션이 없습니다.</strong>
            <span>mock 파일을 생성하면 청크 상태가 여기에 표시됩니다.</span>
          </div>
        )}
      </div>
    </section>
  );
}
