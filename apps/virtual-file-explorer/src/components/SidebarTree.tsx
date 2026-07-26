import { useMemo } from 'react';
import type { DragEvent } from 'react';
import { ChevronDown, ChevronRight, FolderOpen } from 'lucide-react';
import { getChildren, getNode } from '../state/fileSelectors';
import { canMoveNode } from '../state/moveNodes';
import type { FileTree } from '../types';

interface SidebarTreeProps {
  tree: FileTree;
  expandedIds: Set<string>;
  currentFolderId: string;
  dropTargetId: string | null;
  draggingIds: string[];
  onOpenFolder: (folderId: string) => void;
  onToggleFolder: (folderId: string) => void;
  onStartDrag: (folderId: string) => void;
  onEndDrag: () => void;
  onDropTarget: (folderId: string | null) => void;
  onDrop: (folderId: string) => void;
}

interface FolderRow {
  id: string;
  depth: number;
}

function getFolderRows(tree: FileTree, expandedIds: Set<string>) {
  const rows: FolderRow[] = [];

  const visit = (folderId: string, depth: number) => {
    rows.push({ id: folderId, depth });
    if (!expandedIds.has(folderId)) {
      return;
    }

    getChildren(tree, folderId)
      .filter((node) => node.kind === 'folder')
      .sort((left, right) => left.name.localeCompare(right.name, 'ko-KR', { numeric: true }))
      .forEach((folder) => visit(folder.id, depth + 1));
  };

  visit(tree.rootId, 0);
  return rows;
}

export function SidebarTree(props: SidebarTreeProps) {
  const {
    tree,
    expandedIds,
    currentFolderId,
    dropTargetId,
    draggingIds,
    onOpenFolder,
    onToggleFolder,
    onStartDrag,
    onEndDrag,
    onDropTarget,
    onDrop
  } = props;

  const rows = useMemo(() => getFolderRows(tree, expandedIds), [tree, expandedIds]);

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

  return (
    <div className="folderTree">
      {rows.map(({ id, depth }) => {
        const node = getNode(tree, id);
        const expanded = expandedIds.has(id);
        const active = currentFolderId === id;
        const dropTarget = dropTargetId === id;
        const draggable = id !== tree.rootId;

        return (
          <div
            key={id}
            className={`folderTreeRow ${active ? 'active' : ''} ${dropTarget ? 'dropTarget' : ''}`}
            style={{ paddingLeft: `${8 + depth * 16}px` }}
            draggable={draggable}
            aria-grabbed={draggable && draggingIds.includes(id)}
            onDragStart={(event) => {
              if (!draggable) {
                event.preventDefault();
                return;
              }
              onStartDrag(id);
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', id);
            }}
            onDragEnd={onEndDrag}
            onDragOver={(event) => handleDragOver(event, id)}
            onDragLeave={() => dropTarget && onDropTarget(null)}
            onDrop={(event) => handleDrop(event, id)}
          >
            <button
              type="button"
              className="treeTwist"
              aria-label={expanded ? `${node.name} 접기` : `${node.name} 펼치기`}
              onClick={() => onToggleFolder(id)}
            >
              {expanded ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
            </button>
            <button type="button" className="treeFolderButton" onClick={() => onOpenFolder(id)}>
              <FolderOpen size={16} aria-hidden />
              <span>{node.name}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
