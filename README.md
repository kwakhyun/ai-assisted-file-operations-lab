# File Operations Lab

대용량 파일 작업에서 발생하는 세 가지 프론트엔드 시스템 문제를 독립적인 React
애플리케이션으로 구현한 포트폴리오입니다. 순차 업로드의 상태 제어, 10,000개 파일
목록의 가상화, 새로고침 후 복구 가능한 청크 업로드를 다룹니다.

이 프로젝트는 AI 에이전트를 단순 코드 생성기가 아니라 요구사항 분석, 설계 검토,
경계 조건 탐색, 테스트 작성, 브라우저 검증을 수행하는 협업 파트너로 활용했습니다.
최종 범위와 기술 선택, UX 판단, 성능 측정, 변경 승인 책임은 개발자가 직접
담당했습니다.

## Project highlights

| Application | Engineering focus | Evidence |
| --- | --- | --- |
| [Queue Upload](apps/queue-upload) | 순차 큐, pause/resume/cancel, `AbortController`, exponential backoff | 10 unit tests |
| [Virtual File Explorer](apps/virtual-file-explorer) | 16,715개 deterministic node, 10,000 visible rows, tree/flat virtualization | 15 unit tests, 26 DOM rows |
| [Resumable Chunk Upload](apps/resumable-chunk-upload) | 5MB chunk, 최대 3개 병렬 처리, 서버 상태 병합, 새로고침 복구 | 16 unit tests |

총 41개의 단위 테스트가 상태 전이, selector, 이동 규칙, 재시도와 복구 로직을
검증합니다. 각 애플리케이션은 TypeScript type-check와 Vite production build를
독립적으로 통과하도록 구성했습니다.

## Screenshots

<table>
  <tr>
    <th>Queue Upload</th>
    <th>Virtual File Explorer</th>
  </tr>
  <tr>
    <td><img src="docs/images/queue-upload.jpg" alt="순차 멀티 파일 업로드 실행 화면" /></td>
    <td><img src="docs/images/virtual-file-explorer.jpg" alt="10,000개 파일 가상 탐색기 실행 화면" /></td>
  </tr>
  <tr>
    <th colspan="2">Resumable Chunk Upload</th>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/images/resumable-chunk-upload.jpg" alt="최대 3개 병렬 청크 업로드 실행 화면" /></td>
  </tr>
</table>

## Architecture at a glance

```mermaid
flowchart LR
  UI["React UI"] --> State["Typed state model"]
  State --> Pure["Pure domain helpers"]
  State --> Runner["Async runner"]
  Runner --> Fetch["fetch / AbortController"]
  Fetch --> MSW["MSW mock server"]
  Pure --> Tests["Vitest"]
  State --> Tests
```

세 애플리케이션은 UI와 도메인 로직을 분리한다는 원칙을 공유하지만, 문제에 맞는
상태 관리 방식을 선택했습니다. 업로드 큐는 여러 컴포넌트가 같은 큐 상태를
공유하므로 Zustand를 사용했고, 파일 탐색기와 청크 업로드는 action 중심 상태 전이가
명확해 `useReducer`와 순수 helper를 사용했습니다.

자세한 구조는 [Architecture](docs/ARCHITECTURE.md), AI 협업 방식과 검증 원칙은
[AI Collaboration](docs/AI_COLLABORATION.md)에 정리했습니다.

## Run locally

Node.js 22 이상이 필요합니다.

```bash
npm install

# 순차 멀티 파일 업로드
npm run dev:queue

# 대용량 가상 파일 탐색기
npm run dev:explorer

# 재개 가능한 청크 업로드
npm run dev:chunk
```

전체 검증:

```bash
npm run verify
```

## Engineering decisions

- Mock backend가 필요한 업로드 앱은 MSW를 사용해 실제 `fetch`와 HTTP 경계를
  유지했습니다.
- 재시도는 `1s -> 2s -> 4s` exponential backoff와 최대 시도 횟수로 제한했습니다.
- 파일 탐색기는 전체 배열과 DOM 렌더링 비용을 분리하기 위해 TanStack Virtual로
  viewport와 overscan만 렌더링합니다.
- 청크 업로드 복구 시 클라이언트 상태를 그대로 신뢰하지 않고, status API 응답을
  서버의 source of truth로 병합합니다.
- TypeScript discriminated union, exhaustive reducer, `noUncheckedIndexedAccess`와
  명시적 조회 helper로 잘못된 상태와 배열 접근을 방어합니다.

## Performance note

Virtual File Explorer는 `Massive Inbox`에 10,000개의 direct children을 생성합니다.
기존 Chrome 검증에서 10,000 visible rows 중 초기 DOM row는 26개였고, 5초 스크롤
구간에서 평균 60fps를 확인했습니다. 수치는 하드웨어와 브라우저에 따라 달라질 수
있으며, 재현 시 측정 환경과 함께 해석해야 합니다.

## AI-assisted engineering

AI 활용 결과보다 검증 가능한 개발 과정에 초점을 맞췄습니다.

1. 요구사항을 상태 모델과 실패 시나리오로 분해
2. 에이전트가 구현 후보와 edge case를 제안
3. 개발자가 tradeoff와 변경 범위를 결정
4. 순수 로직 테스트와 TypeScript build로 자동 검증
5. 브라우저에서 상호작용과 성능을 수동 검증
6. 발견된 문제를 독립적인 수정 단위로 반영

대표적으로 업로드 중 session 교체 시 stale runner가 새 상태를 오염시키는 문제,
트리 탐색과 메인 목록 위치가 어긋나는 문제, pause 중 backoff가 재개 흐름과
충돌하는 문제를 이 루프로 발견하고 보완했습니다.

## Scope and limitations

- 실제 파일 서버 대신 브라우저에서 실행되는 MSW mock server를 사용합니다.
- 실제 로컬 `File` 객체는 브라우저 보안상 새로고침 후 자동 복원할 수 없으므로,
  동일 파일을 다시 선택해 서버에 저장된 청크부터 이어서 업로드합니다.
- 단위 테스트는 도메인 로직에 집중합니다. 운영 환경으로 확장한다면 Playwright
  기반 E2E와 실제 object storage multipart API 통합을 우선 추가할 예정입니다.
