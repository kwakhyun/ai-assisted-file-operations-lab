# Architecture

## Design principles

세 애플리케이션은 같은 UI를 변형한 예제가 아니라 서로 다른 시스템 제약을 다루는
독립 실행 단위입니다. 공통 원칙은 다음과 같습니다.

- 비동기 실행 상태와 화면 표현 상태를 분리한다.
- 상태 전이는 제한된 union과 reducer/store action으로만 변경한다.
- selector, backoff, chunk 분할, 이동 검증은 React 밖의 순수 함수로 둔다.
- 백엔드 경계가 필요한 기능은 MSW를 통과하는 실제 `fetch`로 실행한다.
- 테스트는 라이브러리 내부 구현보다 프로젝트가 소유한 상태 규칙을 검증한다.

## Queue Upload

```mermaid
flowchart TD
  Source["File input / folder drop"] --> Store["Zustand queue store"]
  Store --> Selector["Next pending selector"]
  Selector --> Runner["Single active runner"]
  Runner --> Tick["Progress / speed / ETA ticks"]
  Runner --> API["MSW upload API"]
  API --> Done["completed"]
  API --> Retry["1s / 2s / 4s retry"]
  Retry --> Runner
  Store --> Controls["pause / resume / cancel"]
  Controls --> Abort["AbortController"]
```

파일 상태는 `pending`, `uploading`, `paused`, `completed`, `failed`, `cancelled`로
제한합니다. runner는 현재 활성 항목이 없을 때 첫 `pending` 항목 하나만 시작해
순차 처리 불변식을 유지합니다.

## Virtual File Explorer

```mermaid
flowchart LR
  Generator["Seeded generator"] --> Tree["Normalized FileTree"]
  Tree --> Selectors["Search / filter / sort selectors"]
  State["useReducer state"] --> Selectors
  Selectors --> Rows["Visible flat or tree rows"]
  Rows --> Virtualizer["TanStack Virtual"]
  Virtualizer --> DOM["Viewport + overscan DOM"]
  State --> Move["Validated move operation"]
  Move --> Tree
```

데이터는 `Record<id, FileNode>`와 `childrenIds`로 정규화했습니다. 플랫 모드는 현재
폴더의 direct children을, 트리 모드는 확장된 descendant를 flatten한 결과를
virtualizer에 전달합니다. 이동은 자기 자신, 현재 부모, descendant로의 잘못된
drop을 차단한 뒤 부모·자식 관계를 동시에 갱신합니다.

## Resumable Chunk Upload

```mermaid
sequenceDiagram
  participant UI
  participant Runner
  participant API as MSW API
  participant Storage as localStorage

  UI->>API: POST /init
  API->>Storage: create or load server state
  UI->>API: GET /status/:uploadId
  API-->>UI: uploaded chunk indexes
  UI->>Runner: merge status and start
  loop maximum 3 concurrent chunks
    Runner->>API: POST /chunk
    API->>Storage: persist uploaded index
  end
  Runner->>API: POST /complete
  API-->>Runner: completed
```

클라이언트 session metadata와 mock server 상태는 서로 다른 key에 저장합니다.
복원 시 status API를 다시 호출하고 서버에 없는 로컬 `uploaded` 상태는 `pending`으로
되돌립니다. session 전환 시 기존 controller를 모두 중단하고, 비동기 응답 적용
직전에 현재 `uploadId`를 재확인해 stale runner를 차단합니다.
