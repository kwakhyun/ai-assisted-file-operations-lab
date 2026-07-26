# AI Collaboration

이 프로젝트에서 AI 에이전트는 구현 속도를 높이는 도구인 동시에, 놓치기 쉬운 상태
경계와 문서 불일치를 찾는 리뷰 파트너로 사용했습니다. 핵심은 생성된 코드를 그대로
채택하는 것이 아니라, 사람이 목표와 승인 기준을 소유하고 자동·수동 검증을 통과한
변경만 반영하는 것입니다.

## Collaboration loop

```mermaid
flowchart LR
  Human["Human: goal and constraints"] --> Agent["Agent: inspect and propose"]
  Agent --> Change["Scoped implementation"]
  Change --> Auto["Tests / type-check / build"]
  Auto --> Manual["Human UX / browser review"]
  Manual --> Decision{"Accept?"}
  Decision -->|No| Agent
  Decision -->|Yes| Commit["Topic-sized change"]
```

### 1. Context first

에이전트가 구현 전에 README, 타입, reducer/store, 테스트를 읽도록 했습니다. 기존
구조와 충돌하는 새 abstraction을 만들기보다 프로젝트가 이미 가진 상태 모델을
확장하도록 작업 범위를 제한했습니다.

### 2. Problem-sized delegation

한 번에 전체 앱을 생성하는 대신 다음과 같이 검증 가능한 문제 단위로 지시했습니다.

- 순차 큐에서 pause와 retry backoff가 충돌하지 않게 만들기
- 트리 모드에서 sidebar 위치와 main viewport를 동기화하기
- session 교체 후 이전 chunk runner의 stale dispatch 차단하기
- 10,000 visible rows에서 실제 DOM row 수와 frame duration 측정하기

### 3. Independent verification

에이전트의 설명은 완료 근거로 사용하지 않았습니다. 변경마다 관련 Vitest를 실행하고
TypeScript type-check와 production build를 통과시켰습니다. UI 변경은 브라우저에서
검색, 선택, drag/drop, pause/resume, 새로고침 복구 흐름을 직접 확인했습니다.

### 4. Human-owned decisions

다음 판단은 개발자가 직접 내렸습니다.

- 각 앱의 사용자 흐름과 완료 조건
- Zustand와 `useReducer`의 적용 범위
- mock server와 client runner의 책임 분리
- UX 문구, 정보 밀도, 오류 복구 방식
- 성능 측정 방법과 결과 해석
- 변경 수용 여부와 commit 경계

## Agent-assisted findings

| Finding | Risk | Resolution |
| --- | --- | --- |
| pause 중 retry timer가 계속 진행 | 재개 시 즉시 요청되거나 상태가 꼬일 수 있음 | pause-aware wait와 runner guard 적용 |
| 트리 sidebar 탐색과 main list 기준 위치 불일치 | breadcrumb와 표시 목록이 서로 다른 폴더를 가리킴 | current folder를 단일 기준으로 selector에 전달 |
| 이전 session의 chunk 응답이 늦게 도착 | 새 session chunk 상태 오염 | controller 일괄 중단 + `uploadId` 재검증 |
| 직접 배열 인덱스 접근 | 누락 chunk를 정상 값처럼 사용할 가능성 | `noUncheckedIndexedAccess`와 조회 helper 적용 |
| README 검증 수와 실제 테스트 수 불일치 | 포트폴리오 신뢰도 저하 | 실행 결과를 기준으로 문서 수치 갱신 |

## Evidence in the repository

- 41 unit tests across three independently runnable applications
- deterministic 16,715-node file dataset
- 10,000-row virtualization with viewport-only DOM rendering
- exhaustive reducer and typed upload state transitions
- MSW handlers that persist mock server state
- CI that runs tests and production builds for every push and pull request
- `AGENTS.md` with repository-specific constraints and verification commands

## Guardrails for future agent work

- 비밀값, 개인 데이터, 브라우저 저장소 dump를 프롬프트나 commit에 포함하지 않습니다.
- 에이전트가 완료했다고 말해도 테스트와 build 결과를 별도로 확인합니다.
- 성능 수치는 환경과 측정 방법을 함께 기록합니다.
- 변경 범위가 넓어지면 먼저 구조와 영향 범위를 재검토합니다.
- 사람이 설명할 수 없는 코드는 채택하지 않습니다.

AI 활용 능력은 많은 코드를 생성하는 속도보다, 에이전트가 올바른 맥락에서 일하도록
제약하고 결과를 재현 가능한 증거로 검증하는 능력에 있다고 판단합니다.
