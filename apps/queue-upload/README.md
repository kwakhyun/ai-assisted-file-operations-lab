# Queue Upload

여러 파일과 폴더를 하나의 큐에 추가하고 한 번에 하나씩 업로드하는 React
애플리케이션입니다.

<img src="../../docs/images/queue-upload.jpg" alt="순차 멀티 파일 업로드 실행 화면" width="900" />

## Key behavior

- 다중 파일 선택, 폴더 선택, drag and drop
- `pending -> uploading -> completed` 순차 처리
- 개별 pause, resume, cancel과 전체 cancel
- 진행률, 속도, 예상 시간 계산
- 네트워크 실패 시 `1s -> 2s -> 4s` 자동 재시도
- 최대 3회 실패 후 수동 재시도
- MSW 기반 upload, pause, resume, cancel API

## Structure

- `src/store/uploadQueueStore.ts`: 큐 상태와 제한된 상태 전이
- `src/hooks/useUploadQueueRunner.ts`: 단일 active item 실행과 retry orchestration
- `src/upload/queueModel.ts`: selector, summary, transition, backoff 순수 함수
- `src/mocks/handlers.ts`: 지연, 속도 변동, 네트워크 오류를 포함한 mock server

## Verify

```bash
npm run test --workspace @file-operations-lab/queue-upload
npm run build --workspace @file-operations-lab/queue-upload
```
