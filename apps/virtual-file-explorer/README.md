# Virtual File Explorer

대규모 파일 트리를 검색하고 이동할 수 있는 가상화 파일 탐색기입니다.

<img src="../../docs/images/virtual-file-explorer.jpg" alt="10,000개 파일 가상 탐색기 실행 화면" width="900" />

## Key behavior

- seeded generator로 16,715개 deterministic node 생성
- 기본 폴더의 10,000 direct children 가상 스크롤
- flat/tree 탐색과 list/grid 보기
- 검색 하이라이트, 타입 필터, 이름·타입·크기·수정일 정렬
- Ctrl/Cmd 다중 선택과 Shift 범위 선택
- 목록과 sidebar 사이 drag and drop 이동
- 자기 자신과 descendant 내부로의 잘못된 이동 차단

## Structure

- `src/data/mockData.ts`: 재현 가능한 대규모 데이터 생성
- `src/state/fileSelectors.ts`: flat/tree visible row 계산
- `src/state/selection.ts`: 다중·범위 선택 규칙
- `src/state/moveNodes.ts`: 부모·자식 관계 이동과 유효성 검증
- `src/components/FileBrowser.tsx`: TanStack Virtual 기반 viewport 렌더링

## Verify

```bash
npm run test --workspace @file-operations-lab/virtual-file-explorer
npm run build --workspace @file-operations-lab/virtual-file-explorer
```
