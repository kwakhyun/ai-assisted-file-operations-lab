# Resumable Chunk Upload

대용량 파일을 5MB 청크로 나눠 최대 3개씩 업로드하고, 새로고침 후 서버 상태를
조회해 이어서 처리하는 React 애플리케이션입니다.

<img src="../../docs/images/resumable-chunk-upload.jpg" alt="최대 3개 병렬 청크 업로드 실행 화면" width="900" />

## Key behavior

- 5MB 청크 분할과 최대 3개 동시 요청
- 청크별 독립 상태와 `1s -> 2s -> 4s` retry
- pause, resume, failed chunk retry, session reset
- localStorage에 client metadata와 mock server 상태를 분리 저장
- 복원 시 status API 결과를 source of truth로 병합
- 이미 업로드된 청크 skip
- session 교체 시 stale runner abort와 `uploadId` guard

## Structure

- `src/upload/chunkModel.ts`: 분할, batch 선택, 상태 병합, 완료 조건
- `src/upload/sessionReducer.ts`: exhaustive session/chunk 상태 전이
- `src/upload/storage.ts`: client session persistence
- `src/mocks/handlers.ts`: init, chunk, status, complete mock API
- `src/App.tsx`: 병렬 runner와 복구 orchestration

## Verify

```bash
npm run test --workspace @file-operations-lab/resumable-chunk-upload
npm run build --workspace @file-operations-lab/resumable-chunk-upload
```
