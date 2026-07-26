import { useMemo, useRef } from 'react';
import type { DragEvent, MouseEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, ChevronDown, ChevronRight } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { getNode } from '../state/fileSelectors';
import { canMoveNode } from '../state/moveNodes';
import type { BrowserMode, FileTree, FileType, SortDirection, SortKey, TreeRow, ViewMode } from '../types';
import { formatBytes, formatDate } from '../utils/format';
import { typeIcons } from '../utils/fileIcons';

interface FileBrowserProps {
  tree: FileTree;
  rows: TreeRow[];
  expandedIds: Set<string>;
  selectedIds: Set<string>;
  mode: BrowserMode;
  viewMode: ViewMode;
  sortKey: SortKey;
  sortDirection: SortDirection;
  query: string;
  fileTypeFilter: FileType | 'all';
  dropTargetId: string | null;
  draggingIds: string[];
  onSelect: (nodeId: string, event: Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>) => void;
  onOpenFolder: (folderId: string) => void;
  onToggleFolder: (folderId: string) => void;
  onSort: (sortKey: SortKey) => void;
  onStartDrag: (nodeId: string) => void;
  onEndDrag: () => void;
  onDropTarget: (folderId: string | null) => void;
  onDrop: (folderId: string) => void;
  onClearSelection: () => void;
}

const GRID_COLUMNS = 4;
const sortableColumns: Array<{ key: SortKey; label: string; className?: string }> = [
  { key: 'name', label: '이름' },
  { key: 'fileType', label: '타입', className: 'typeHeader' },
  { key: 'size', label: '크기', className: 'sizeHeader' },
  { key: 'modifiedAt', label: '수정일', className: 'dateHeader' }
];

function highlightName(name: string, query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return name;
  }

  const index = name.toLowerCase().indexOf(normalized);
  if (index < 0) {
    return name;
  }

  return (
    <>
      {name.slice(0, index)}
      <mark>{name.slice(index, index + normalized.length)}</mark>
      {name.slice(index + normalized.length)}
    </>
  );
}

export function FileBrowser(props: FileBrowserProps) {
  const {
    tree,
    rows,
    expandedIds,
    selectedIds,
    mode,
    viewMode,
    sortKey,
    sortDirection,
    query,
    fileTypeFilter,
    dropTargetId,
    draggingIds,
    onSelect,
    onOpenFolder,
    onToggleFolder,
    onSort,
    onStartDrag,
    onEndDrag,
    onDropTarget,
    onDrop,
    onClearSelection
  } = props;

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualCount = viewMode === 'grid' ? Math.ceil(rows.length / GRID_COLUMNS) : rows.length;
  const virtualizer = useVirtualizer({
    count: virtualCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => (viewMode === 'grid' ? 154 : 58),
    overscan: 12
  });

  const virtualItems = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();

  const gridRows = useMemo(() => {
    const chunks: TreeRow[][] = [];
    for (let index = 0; index < rows.length; index += GRID_COLUMNS) {
      chunks.push(rows.slice(index, index + GRID_COLUMNS));
    }
    return chunks;
  }, [rows]);

  const canDropOn = (folderId: string) =>
    draggingIds.length > 0 && draggingIds.some((id) => canMoveNode(tree, id, folderId));

  const handleDragOver = (event: DragEvent, folderId: string) => {
    if (!canDropOn(folderId)) {
      return;
    }
    event.preventDefault();
    onDropTarget(folderId);
  };

  const handleDrop = (event: DragEvent, folderId: string) => {
    if (!canDropOn(folderId)) {
      return;
    }
    event.preventDefault();
    onDrop(folderId);
  };

  const renderSortIcon = (columnKey: SortKey) => {
    if (sortKey !== columnKey) {
      return <ChevronsUpDown size={14} aria-hidden />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp size={14} aria-hidden />
    ) : (
      <ArrowDown size={14} aria-hidden />
    );
  };

  const getSortLabel = (columnKey: SortKey, label: string) => {
    if (sortKey !== columnKey) {
      return `${label} 정렬`;
    }
    return `${label} ${sortDirection === 'asc' ? '오름차순' : '내림차순'} 정렬`;
  };

  const renderNode = (row: TreeRow, variant: 'list' | 'grid') => {
    const node = getNode(tree, row.id);
    const Icon = typeIcons[node.fileType];
    const selected = selectedIds.has(node.id);
    const dropTarget = dropTargetId === node.id;
    const isFolder = node.kind === 'folder';

    return (
      <article
        key={node.id}
        className={[
          variant === 'list' ? 'fileRow' : 'fileCard',
          selected ? 'selected' : '',
          dropTarget ? 'dropTarget' : ''
        ].join(' ')}
        role="option"
        tabIndex={0}
        aria-selected={selected}
        draggable
        onClick={(event) => onSelect(node.id, event)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && isFolder) {
            onOpenFolder(node.id);
          }
          if (event.key === ' ') {
            event.preventDefault();
            onSelect(node.id, event);
          }
        }}
        onDoubleClick={() => isFolder && onOpenFolder(node.id)}
        onDragStart={(event) => {
          onStartDrag(node.id);
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', node.id);
        }}
        onDragEnd={onEndDrag}
        onDragOver={(event) => isFolder && handleDragOver(event, node.id)}
        onDragLeave={() => dropTarget && onDropTarget(null)}
        onDrop={(event) => isFolder && handleDrop(event, node.id)}
        style={
          variant === 'list'
            ? { paddingLeft: mode === 'tree' ? `${20 + Math.max(row.depth - 1, 0) * 18}px` : undefined }
            : undefined
        }
      >
        <div className="nameCell">
          <div className="nodeIcon">
            {mode === 'tree' && isFolder && variant === 'list' && (
              <button
                type="button"
                className="expandButton"
                aria-label={expandedIds.has(node.id) ? `${node.name} 접기` : `${node.name} 펼치기`}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleFolder(node.id);
                }}
              >
                {expandedIds.has(node.id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            )}
            <Icon size={variant === 'grid' ? 24 : 18} aria-hidden />
          </div>
          <div className="fileName">
            <strong title={node.name}>{highlightName(node.name, query)}</strong>
            {variant === 'grid' && (
              <span>
                {node.kind === 'folder'
                  ? `${node.childrenIds.length.toLocaleString()} items`
                  : node.fileType}
              </span>
            )}
          </div>
        </div>
        {variant === 'list' && (
          <>
            <span className="typeCell">{node.kind === 'folder' ? 'Folder' : node.fileType}</span>
            <span className="sizeCell">{node.kind === 'folder' ? '-' : formatBytes(node.size)}</span>
            <span className="dateCell">{formatDate(node.modifiedAt)}</span>
          </>
        )}
        {variant === 'grid' && (
          <div className="cardMeta">
            <span>{node.kind === 'folder' ? `${node.childrenIds.length.toLocaleString()} items` : formatBytes(node.size)}</span>
            <span>{formatDate(node.modifiedAt)}</span>
          </div>
        )}
      </article>
    );
  };

  if (rows.length === 0) {
    const hasActiveFilters = query.trim().length > 0 || fileTypeFilter !== 'all';

    return (
      <section className="browserEmpty">
        <strong>{hasActiveFilters ? '조건에 맞는 항목이 없습니다' : '이 폴더는 비어 있습니다'}</strong>
        <span>
          {hasActiveFilters
            ? '검색어를 줄이거나 파일 타입 필터를 전체로 변경해 보세요.'
            : '다른 폴더를 선택하거나 항목을 이 위치로 이동해 보세요.'}
        </span>
      </section>
    );
  }

  return (
    <section
      className="browserPanel"
      aria-label="파일 목록"
      onClick={(event) => event.currentTarget === event.target && onClearSelection()}
    >
      {viewMode === 'list' && (
        <div className="listHeader">
          {sortableColumns.map((column) => (
            <button
              key={column.key}
              type="button"
              className={[
                'headerSortButton',
                column.className ?? '',
                sortKey === column.key ? 'active' : ''
              ].join(' ')}
              aria-label={getSortLabel(column.key, column.label)}
              aria-pressed={sortKey === column.key}
              onClick={() => onSort(column.key)}
            >
              <span>{column.label}</span>
              {renderSortIcon(column.key)}
            </button>
          ))}
        </div>
      )}
      <div
        ref={scrollRef}
        className={viewMode === 'grid' ? 'virtualGridViewport' : 'virtualViewport'}
        role="listbox"
        aria-multiselectable="true"
      >
        <div className="virtualCanvas" style={{ height: `${totalSize}px` }}>
          {virtualItems.map((virtualItem) => {
            if (viewMode === 'grid') {
              return (
                <div
                  key={virtualItem.key}
                  className="virtualGridRow"
                  style={{ transform: `translateY(${virtualItem.start}px)` }}
                >
                  {gridRows[virtualItem.index]?.map((row) => renderNode(row, 'grid'))}
                </div>
              );
            }

            const row = rows[virtualItem.index];
            if (!row) {
              return null;
            }
            return (
              <div
                key={virtualItem.key}
                className="virtualListRow"
                style={{ transform: `translateY(${virtualItem.start}px)` }}
              >
                {renderNode(row, 'list')}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
