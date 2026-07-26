import type { FileNode, FileTree } from '../types';
import { isDescendant } from './fileSelectors';

export function canMoveNode(tree: FileTree, nodeId: string, targetFolderId: string) {
  const node = tree.nodes[nodeId];
  const target = tree.nodes[targetFolderId];

  if (!node || !target || target.kind !== 'folder') {
    return false;
  }

  if (node.id === target.id || node.parentId === target.id) {
    return false;
  }

  return !isDescendant(tree, target.id, node.id);
}

export function moveNodes(tree: FileTree, nodeIds: string[], targetFolderId: string): FileTree {
  const selected = new Set(nodeIds);
  const movableIds = nodeIds
    .filter((id) => {
      let cursor = tree.nodes[id];
      while (cursor?.parentId) {
        if (selected.has(cursor.parentId)) {
          return false;
        }
        cursor = tree.nodes[cursor.parentId];
      }
      return true;
    })
    .filter((id) => canMoveNode(tree, id, targetFolderId));

  if (movableIds.length === 0) {
    return tree;
  }

  const nodes: Record<string, FileNode> = {};
  Object.entries(tree.nodes).forEach(([id, node]) => {
    nodes[id] = {
      ...node,
      childrenIds: [...node.childrenIds]
    };
  });

  const getClonedNode = (id: string) => {
    const node = nodes[id];
    if (!node) {
      throw new Error(`Missing cloned file node: ${id}`);
    }
    return node;
  };

  movableIds.forEach((id) => {
    const node = getClonedNode(id);
    if (node.parentId) {
      const parent = getClonedNode(node.parentId);
      parent.childrenIds = parent.childrenIds.filter(
        (childId) => childId !== id
      );
    }
    const target = getClonedNode(targetFolderId);
    target.childrenIds.push(id);
    nodes[id] = {
      ...node,
      parentId: targetFolderId,
      depth: target.depth + 1
    };

    const updateDescendants = (parentId: string) => {
      const parent = getClonedNode(parentId);
      parent.childrenIds.forEach((childId) => {
        const child = getClonedNode(childId);
        nodes[childId] = {
          ...child,
          depth: parent.depth + 1
        };
        updateDescendants(childId);
      });
    };

    updateDescendants(id);
  });

  return {
    ...tree,
    nodes
  };
}
