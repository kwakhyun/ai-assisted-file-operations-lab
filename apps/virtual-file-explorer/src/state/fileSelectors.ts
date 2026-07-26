import type { FileNode, FileTree, FileType, SortDirection, SortKey, TreeRow } from '../types';

export function getNode(tree: FileTree, id: string): FileNode {
  const node = tree.nodes[id];
  if (!node) {
    throw new Error(`Missing file node: ${id}`);
  }
  return node;
}

export function getChildren(tree: FileTree, parentId: string): FileNode[] {
  return getNode(tree, parentId).childrenIds.map((id) => getNode(tree, id));
}

export function getBreadcrumb(tree: FileTree, nodeId: string) {
  const path: FileNode[] = [];
  let cursor: FileNode | undefined = tree.nodes[nodeId];

  while (cursor) {
    path.unshift(cursor);
    cursor = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
  }

  return path;
}

export function getContainingFolderId(tree: FileTree, nodeId: string) {
  const node = getNode(tree, nodeId);
  if (node.kind === 'folder') {
    return node.id;
  }

  if (!node.parentId) {
    throw new Error(`File node has no parent folder: ${nodeId}`);
  }
  return node.parentId;
}

export function getFolderPathIds(tree: FileTree, folderId: string) {
  return getBreadcrumb(tree, folderId)
    .filter((node) => node.kind === 'folder')
    .map((node) => node.id);
}

export function isDescendant(tree: FileTree, candidateId: string, ancestorId: string) {
  let cursor = tree.nodes[candidateId];

  while (cursor?.parentId) {
    if (cursor.parentId === ancestorId) {
      return true;
    }
    cursor = tree.nodes[cursor.parentId];
  }

  return false;
}

export function sortNodes(nodes: FileNode[], sortKey: SortKey, direction: SortDirection) {
  const multiplier = direction === 'asc' ? 1 : -1;

  return [...nodes].sort((left, right) => {
    if (left.kind !== right.kind) {
      return left.kind === 'folder' ? -1 : 1;
    }

    let result = 0;
    if (sortKey === 'name') {
      result = left.name.localeCompare(right.name, 'ko-KR', { numeric: true });
    } else if (sortKey === 'fileType') {
      result = left.fileType.localeCompare(right.fileType, 'ko-KR', { numeric: true });
    } else if (sortKey === 'size') {
      result = left.size - right.size;
    } else {
      result = new Date(left.modifiedAt).getTime() - new Date(right.modifiedAt).getTime();
    }

    return result * multiplier;
  });
}

export function filterNodes(nodes: FileNode[], query: string, fileType: FileType | 'all') {
  const normalizedQuery = query.trim().toLowerCase();

  return nodes.filter((node) => {
    const matchesQuery =
      normalizedQuery.length === 0 || node.name.toLowerCase().includes(normalizedQuery);
    const matchesType =
      fileType === 'all' || node.kind === 'folder' || node.fileType === fileType;
    return matchesQuery && matchesType;
  });
}

export function getVisibleFlatRows(
  tree: FileTree,
  folderId: string,
  query: string,
  fileType: FileType | 'all',
  sortKey: SortKey,
  direction: SortDirection
): TreeRow[] {
  const children = sortNodes(filterNodes(getChildren(tree, folderId), query, fileType), sortKey, direction);
  return children.map((node) => ({
    id: node.id,
    depth: node.depth
  }));
}

export function getVisibleTreeRows(
  tree: FileTree,
  expandedIds: Set<string>,
  query: string,
  fileType: FileType | 'all',
  sortKey: SortKey,
  direction: SortDirection,
  rootId = tree.rootId
): TreeRow[] {
  const visit = (parentId: string): TreeRow[] => {
    const rows: TreeRow[] = [];
    const children = sortNodes(getChildren(tree, parentId), sortKey, direction);

    children.forEach((node) => {
      const isVisible = filterNodes([node], query, fileType).length > 0;
      const childRows =
        node.kind === 'folder' && expandedIds.has(node.id) ? visit(node.id) : [];

      if (isVisible || childRows.length > 0) {
        rows.push({
          id: node.id,
          depth: node.depth
        });
        rows.push(...childRows);
      }
    });

    return rows;
  };

  return visit(rootId);
}

export function getTotalSize(tree: FileTree, ids: Iterable<string>) {
  let total = 0;
  for (const id of ids) {
    const node = tree.nodes[id];
    if (node?.kind === 'file') {
      total += node.size;
    }
  }
  return total;
}

export function countNodes(tree: FileTree) {
  return Object.keys(tree.nodes).length;
}
