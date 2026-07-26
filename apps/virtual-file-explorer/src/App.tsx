import { useMemo, useReducer } from 'react';
import type { MouseEvent } from 'react';
import {
  ChevronsUp,
  ChevronRight,
  Database,
  Grid3X3,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from 'lucide-react';
import { FileBrowser } from './components/FileBrowser';
import { SidebarTree } from './components/SidebarTree';
import { createMockFileTree } from './data/mockData';
import {
  countNodes,
  getBreadcrumb,
  getContainingFolderId,
  getFolderPathIds,
  getNode,
  getTotalSize,
  getVisibleFlatRows,
  getVisibleTreeRows
} from './state/fileSelectors';
import { moveNodes } from './state/moveNodes';
import { selectByClick } from './state/selection';
import type {
  BrowserMode,
  BrowserState,
  FileTree,
  FileType,
  SortDirection,
  SortKey,
  ViewMode
} from './types';
import { formatBytes } from './utils/format';

type AppState = BrowserState & {
  tree: FileTree;
  sidebarCollapsed: boolean;
};

type AppAction =
  | { type: 'open-folder'; folderId: string }
  | { type: 'toggle-sidebar' }
  | { type: 'collapse-all-folders' }
  | { type: 'toggle-expanded'; folderId: string }
  | { type: 'set-mode'; mode: BrowserMode }
  | { type: 'set-view-mode'; viewMode: ViewMode }
  | { type: 'set-query'; query: string }
  | { type: 'set-file-type'; fileType: FileType | 'all' }
  | { type: 'set-sort'; sortKey: SortKey }
  | { type: 'select'; nodeId: string; visibleIds: string[]; event: Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'> }
  | { type: 'start-drag'; nodeId: string }
  | { type: 'end-drag' }
  | { type: 'set-drop-target'; folderId: string | null }
  | { type: 'move-dragging'; folderId: string }
  | { type: 'clear-selection' };

const fileTypeOptions: Array<{ value: FileType | 'all'; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'image', label: '이미지' },
  { value: 'document', label: '문서' },
  { value: 'video', label: '동영상' },
  { value: 'archive', label: '압축' },
  { value: 'audio', label: '오디오' },
  { value: 'code', label: '코드' },
  { value: 'spreadsheet', label: '시트' },
  { value: 'other', label: '기타' }
];

const sortOptions: Array<{ value: SortKey; label: string }> = [
  { value: 'name', label: '이름' },
  { value: 'fileType', label: '타입' },
  { value: 'size', label: '크기' },
  { value: 'modifiedAt', label: '수정일' }
];

function createInitialState(): AppState {
  const tree = createMockFileTree();
  return {
    tree,
    currentFolderId: tree.massiveInboxId,
    expandedIds: new Set([tree.rootId, tree.massiveInboxId, 'folder-shared-projects']),
    selectedIds: new Set(),
    lastSelectedId: null,
    mode: 'flat',
    viewMode: 'list',
    searchQuery: '',
    fileTypeFilter: 'all',
    sortKey: 'name',
    sortDirection: 'asc',
    draggingIds: [],
    dropTargetId: null,
    sidebarCollapsed: false
  };
}

function expandFolderPath(tree: FileTree, expandedIds: Set<string>, folderId: string) {
  return new Set([...expandedIds, ...getFolderPathIds(tree, folderId)]);
}

function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'open-folder':
      return {
        ...state,
        currentFolderId: action.folderId,
        expandedIds: expandFolderPath(state.tree, state.expandedIds, action.folderId)
      };
    case 'toggle-sidebar':
      return {
        ...state,
        sidebarCollapsed: !state.sidebarCollapsed,
        dropTargetId: null
      };
    case 'collapse-all-folders':
      return {
        ...state,
        expandedIds: new Set(),
        dropTargetId: null
      };
    case 'toggle-expanded': {
      const expandedIds = new Set(state.expandedIds);
      if (expandedIds.has(action.folderId)) {
        expandedIds.delete(action.folderId);
      } else {
        expandedIds.add(action.folderId);
      }
      return { ...state, expandedIds };
    }
    case 'set-mode':
      return { ...state, mode: action.mode };
    case 'set-view-mode':
      return { ...state, viewMode: action.viewMode };
    case 'set-query':
      return { ...state, searchQuery: action.query };
    case 'set-file-type':
      return { ...state, fileTypeFilter: action.fileType };
    case 'set-sort':
      if (state.sortKey === action.sortKey) {
        return {
          ...state,
          sortDirection: state.sortDirection === 'asc' ? 'desc' : 'asc'
        };
      }
      return { ...state, sortKey: action.sortKey, sortDirection: 'asc' };
    case 'select': {
      const next = selectByClick({
        visibleIds: action.visibleIds,
        selectedIds: state.selectedIds,
        lastSelectedId: state.lastSelectedId,
        clickedId: action.nodeId,
        ctrlKey: action.event.ctrlKey,
        metaKey: action.event.metaKey,
        shiftKey: action.event.shiftKey
      });
      if (state.mode !== 'tree') {
        return { ...state, ...next };
      }

      const currentFolderId = getContainingFolderId(state.tree, action.nodeId);
      return {
        ...state,
        ...next,
        currentFolderId,
        expandedIds: expandFolderPath(state.tree, state.expandedIds, currentFolderId)
      };
    }
    case 'start-drag': {
      const draggingIds = state.selectedIds.has(action.nodeId)
        ? [...state.selectedIds]
        : [action.nodeId];
      return {
        ...state,
        draggingIds,
        selectedIds: new Set(draggingIds),
        lastSelectedId: action.nodeId
      };
    }
    case 'end-drag':
      return {
        ...state,
        draggingIds: [],
        dropTargetId: null
      };
    case 'set-drop-target':
      if (state.dropTargetId === action.folderId) {
        return state;
      }
      return { ...state, dropTargetId: action.folderId };
    case 'move-dragging': {
      const tree = moveNodes(state.tree, state.draggingIds, action.folderId);
      const moved = tree !== state.tree;
      return {
        ...state,
        tree,
        selectedIds: moved ? new Set() : state.selectedIds,
        lastSelectedId: moved ? null : state.lastSelectedId,
        dropTargetId: null,
        draggingIds: []
      };
    }
    case 'clear-selection':
      return {
        ...state,
        selectedIds: new Set(),
        lastSelectedId: null
      };
    default:
      return assertNever(action);
  }
}

function sortLabel(sortKey: SortKey, direction: SortDirection) {
  const option = sortOptions.find((item) => item.value === sortKey);
  return `${option?.label ?? sortKey} ${direction === 'asc' ? '오름차순' : '내림차순'}`;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled app action: ${JSON.stringify(value)}`);
}

export function App() {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  const currentFolder = getNode(state.tree, state.currentFolderId);
  const breadcrumbs = useMemo(
    () => getBreadcrumb(state.tree, state.currentFolderId),
    [state.tree, state.currentFolderId]
  );

  const visibleRows = useMemo(() => {
    if (state.mode === 'flat') {
      return getVisibleFlatRows(
        state.tree,
        state.currentFolderId,
        state.searchQuery,
        state.fileTypeFilter,
        state.sortKey,
        state.sortDirection
      );
    }

    return getVisibleTreeRows(
      state.tree,
      state.expandedIds,
      state.searchQuery,
      state.fileTypeFilter,
      state.sortKey,
      state.sortDirection,
      state.currentFolderId
    );
  }, [
    state.tree,
    state.currentFolderId,
    state.mode,
    state.expandedIds,
    state.searchQuery,
    state.fileTypeFilter,
    state.sortKey,
    state.sortDirection
  ]);

  const visibleIds = useMemo(() => visibleRows.map((row) => row.id), [visibleRows]);
  const selectedSize = useMemo(
    () => getTotalSize(state.tree, state.selectedIds),
    [state.tree, state.selectedIds]
  );
  const totalCount = useMemo(() => countNodes(state.tree), [state.tree]);

  return (
    <main className={`appShell ${state.sidebarCollapsed ? 'sidebarCollapsed' : ''}`}>
      <aside
        className={`sidebar ${state.sidebarCollapsed ? 'collapsed' : ''}`}
        aria-label="폴더 트리"
        aria-expanded={!state.sidebarCollapsed}
      >
        <div className="brand">
          <Database size={22} aria-hidden className="brandIcon" />
          <div className="brandText">
            <strong>Atlas Drive</strong>
            <span>{totalCount.toLocaleString()} items</span>
          </div>
          {!state.sidebarCollapsed && (
            <button
              type="button"
              className="sidebarToggle"
              aria-label="전체 폴더 접기"
              title="전체 폴더 접기"
              disabled={state.expandedIds.size === 0}
              onClick={() => dispatch({ type: 'collapse-all-folders' })}
            >
              <ChevronsUp size={17} aria-hidden />
            </button>
          )}
          <button
            type="button"
            className="sidebarToggle"
            aria-label={state.sidebarCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
            title={state.sidebarCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
            onClick={() => dispatch({ type: 'toggle-sidebar' })}
          >
            {state.sidebarCollapsed ? (
              <PanelLeftOpen size={17} aria-hidden />
            ) : (
              <PanelLeftClose size={17} aria-hidden />
            )}
          </button>
        </div>
        {!state.sidebarCollapsed && (
          <SidebarTree
            tree={state.tree}
            expandedIds={state.expandedIds}
            currentFolderId={state.currentFolderId}
            dropTargetId={state.dropTargetId}
            draggingIds={state.draggingIds}
            onOpenFolder={(folderId) => dispatch({ type: 'open-folder', folderId })}
            onToggleFolder={(folderId) => dispatch({ type: 'toggle-expanded', folderId })}
            onStartDrag={(folderId) => dispatch({ type: 'start-drag', nodeId: folderId })}
            onEndDrag={() => dispatch({ type: 'end-drag' })}
            onDropTarget={(folderId) => dispatch({ type: 'set-drop-target', folderId })}
            onDrop={(folderId) => dispatch({ type: 'move-dragging', folderId })}
          />
        )}
      </aside>

      <section className="content">
        <header className="topbar">
          <div>
            <nav className="breadcrumb" aria-label="현재 위치">
              {breadcrumbs.map((node, index) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => node.kind === 'folder' && dispatch({ type: 'open-folder', folderId: node.id })}
                >
                  {index > 0 && <ChevronRight size={14} aria-hidden />}
                  <span>{node.name}</span>
                </button>
              ))}
            </nav>
            <h1>{currentFolder.name}</h1>
          </div>
          <div className="selectionSummary" aria-live="polite">
            <strong>{state.selectedIds.size.toLocaleString()}</strong>
            <span>선택됨 · {formatBytes(selectedSize)}</span>
          </div>
        </header>

        <section className="toolbar" aria-label="파일 목록 제어">
          <label className="searchBox">
            <Search size={17} aria-hidden />
            <input
              value={state.searchQuery}
              onChange={(event) => dispatch({ type: 'set-query', query: event.target.value })}
              placeholder="파일 또는 폴더 검색"
            />
          </label>

          <select
            aria-label="파일 타입 필터"
            value={state.fileTypeFilter}
            onChange={(event) =>
              dispatch({ type: 'set-file-type', fileType: event.target.value as FileType | 'all' })
            }
          >
            {fileTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <div className="sortGroup" aria-label="정렬">
            {sortOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={state.sortKey === option.value ? 'active' : ''}
                onClick={() => dispatch({ type: 'set-sort', sortKey: option.value })}
                aria-label={`${option.label} 정렬`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="segmented" aria-label="목록 모드">
            <button
              type="button"
              className={state.mode === 'flat' ? 'active' : ''}
              onClick={() => dispatch({ type: 'set-mode', mode: 'flat' })}
            >
              플랫
            </button>
            <button
              type="button"
              className={state.mode === 'tree' ? 'active' : ''}
              onClick={() => dispatch({ type: 'set-mode', mode: 'tree' })}
            >
              트리
            </button>
          </div>

          <div className="iconToggle" aria-label="보기 방식">
            <button
              type="button"
              className={state.viewMode === 'list' ? 'active' : ''}
              title="리스트"
              aria-label="리스트 보기"
              onClick={() => dispatch({ type: 'set-view-mode', viewMode: 'list' })}
            >
              <List size={17} aria-hidden />
            </button>
            <button
              type="button"
              className={state.viewMode === 'grid' ? 'active' : ''}
              title="그리드"
              aria-label="그리드 보기"
              onClick={() => dispatch({ type: 'set-view-mode', viewMode: 'grid' })}
            >
              <Grid3X3 size={17} aria-hidden />
            </button>
          </div>
        </section>

        <div className="metaLine">
          <span>{visibleRows.length.toLocaleString()} visible rows</span>
          <span>{sortLabel(state.sortKey, state.sortDirection)}</span>
          <span>{state.draggingIds.length > 0 ? `${state.draggingIds.length}개 드래그 중` : '드래그 이동 가능'}</span>
        </div>

        <FileBrowser
          tree={state.tree}
          rows={visibleRows}
          expandedIds={state.expandedIds}
          selectedIds={state.selectedIds}
          mode={state.mode}
          viewMode={state.viewMode}
          sortKey={state.sortKey}
          sortDirection={state.sortDirection}
          query={state.searchQuery}
          fileTypeFilter={state.fileTypeFilter}
          dropTargetId={state.dropTargetId}
          draggingIds={state.draggingIds}
          onSelect={(nodeId, event) => dispatch({ type: 'select', nodeId, visibleIds, event })}
          onOpenFolder={(folderId) => dispatch({ type: 'open-folder', folderId })}
          onToggleFolder={(folderId) => dispatch({ type: 'toggle-expanded', folderId })}
          onSort={(sortKey) => dispatch({ type: 'set-sort', sortKey })}
          onStartDrag={(nodeId) => dispatch({ type: 'start-drag', nodeId })}
          onEndDrag={() => dispatch({ type: 'end-drag' })}
          onDropTarget={(folderId) => dispatch({ type: 'set-drop-target', folderId })}
          onDrop={(folderId) => dispatch({ type: 'move-dragging', folderId })}
          onClearSelection={() => dispatch({ type: 'clear-selection' })}
        />
      </section>
    </main>
  );
}
