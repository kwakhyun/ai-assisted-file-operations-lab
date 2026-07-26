import { createMockFileTree } from '../data/mockData';
import {
  countNodes,
  getChildren,
  getContainingFolderId,
  getFolderPathIds,
  getNode,
  getVisibleFlatRows,
  getVisibleTreeRows,
  isDescendant
} from '../state/fileSelectors';
import { canMoveNode, moveNodes } from '../state/moveNodes';
import { selectByClick } from '../state/selection';

describe('large file tree data', () => {
  const tree = createMockFileTree();

  it('generates at least 10,000 files and folders', () => {
    expect(countNodes(tree)).toBeGreaterThanOrEqual(10000);
  });

  it('places at least 10,000 direct children under Massive Inbox', () => {
    expect(getChildren(tree, tree.massiveInboxId).length).toBeGreaterThanOrEqual(10000);
  });

  it('creates a 3-4 depth tree outside the massive folder', () => {
    const deepest = Object.values(tree.nodes).reduce((max, node) => Math.max(max, node.depth), 0);
    expect(deepest).toBeGreaterThanOrEqual(4);
  });
});

describe('file list selectors', () => {
  const tree = createMockFileTree();

  it('flattens the current folder for flat mode', () => {
    const rows = getVisibleFlatRows(tree, tree.massiveInboxId, '', 'all', 'name', 'asc');
    expect(rows.length).toBeGreaterThanOrEqual(10000);
    expect(rows.every((row) => getNode(tree, row.id).parentId === tree.massiveInboxId)).toBe(true);
  });

  it('flattens expanded folders for tree mode', () => {
    const rows = getVisibleTreeRows(
      tree,
      new Set([tree.rootId, tree.massiveInboxId]),
      '',
      'all',
      'name',
      'asc'
    );
    expect(rows.some((row) => row.id === tree.massiveInboxId)).toBe(true);
    expect(rows.some((row) => getNode(tree, row.id).parentId === tree.massiveInboxId)).toBe(true);
  });

  it('uses the current folder as the tree mode root when navigating from the sidebar', () => {
    const department = getChildren(tree, tree.rootId).find((node) => node.name === 'Engineering')!;
    const project = getChildren(tree, department.id).find((node) => node.kind === 'folder')!;
    const phase = getChildren(tree, project.id).find((node) => node.kind === 'folder')!;

    const rows = getVisibleTreeRows(
      tree,
      new Set([tree.rootId, department.id, project.id, phase.id]),
      '',
      'all',
      'name',
      'asc',
      phase.id
    );

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => getNode(tree, row.id).parentId === phase.id)).toBe(true);
  });

  it('keeps ancestor folders visible when a descendant matches tree search', () => {
    const department = getChildren(tree, tree.rootId).find((node) => node.name === 'Design')!;
    const project = getChildren(tree, department.id).find((node) => node.kind === 'folder')!;
    const phase = getChildren(tree, project.id).find((node) => node.kind === 'folder')!;
    const file = getChildren(tree, phase.id).find((node) => node.kind === 'file')!;

    const rows = getVisibleTreeRows(
      tree,
      new Set([tree.rootId, department.id, project.id, phase.id]),
      file.name,
      'all',
      'name',
      'asc'
    );
    const ids = rows.map((row) => row.id);

    expect(ids).toEqual([department.id, project.id, phase.id, file.id]);
  });

  it('filters by search query and file type while preserving folders', () => {
    const rows = getVisibleFlatRows(tree, tree.massiveInboxId, 'inbox-file', 'image', 'name', 'asc');
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.every((row) => {
        const node = getNode(tree, row.id);
        return node.kind === 'folder' || (node.fileType === 'image' && node.name.includes('inbox-file'));
      })
    ).toBe(true);
  });

  it('sorts visible rows by file type when the type column is selected', () => {
    const rows = getVisibleFlatRows(tree, tree.massiveInboxId, '', 'all', 'fileType', 'asc');
    const fileTypes = rows
      .map((row) => getNode(tree, row.id))
      .filter((node) => node.kind === 'file')
      .map((node) => node.fileType);
    const sorted = [...fileTypes].sort((left, right) =>
      left.localeCompare(right, 'ko-KR', { numeric: true })
    );

    expect(fileTypes).toEqual(sorted);
  });

  it('resolves tree row selection to the folder path used by sidebar and breadcrumb', () => {
    const department = getChildren(tree, tree.rootId).find((node) => node.name === 'Design')!;
    const project = getChildren(tree, department.id).find((node) => node.kind === 'folder')!;
    const phase = getChildren(tree, project.id).find((node) => node.kind === 'folder')!;
    const file = getChildren(tree, phase.id).find((node) => node.kind === 'file')!;

    expect(getContainingFolderId(tree, project.id)).toBe(project.id);
    expect(getContainingFolderId(tree, file.id)).toBe(phase.id);
    expect(getFolderPathIds(tree, phase.id)).toEqual([
      tree.rootId,
      department.id,
      project.id,
      phase.id
    ]);
  });
});

describe('selection behavior', () => {
  const visibleIds = ['a', 'b', 'c', 'd', 'e'];

  it('toggles individual selection with ctrl/cmd click', () => {
    const first = selectByClick({
      visibleIds,
      selectedIds: new Set(),
      lastSelectedId: null,
      clickedId: 'b',
      ctrlKey: true
    });
    const second = selectByClick({
      visibleIds,
      selectedIds: first.selectedIds,
      lastSelectedId: first.lastSelectedId,
      clickedId: 'b',
      metaKey: true
    });

    expect(first.selectedIds.has('b')).toBe(true);
    expect(second.selectedIds.has('b')).toBe(false);
  });

  it('selects a range with shift click', () => {
    const selected = selectByClick({
      visibleIds,
      selectedIds: new Set(['b']),
      lastSelectedId: 'b',
      clickedId: 'e',
      shiftKey: true
    });

    expect([...selected.selectedIds]).toEqual(['b', 'c', 'd', 'e']);
  });
});

describe('move operation', () => {
  const tree = createMockFileTree();
  const sourceFolder = getChildren(tree, tree.rootId).find((node) => node.name === 'Design')!;
  const targetFolder = getChildren(tree, tree.rootId).find((node) => node.name === 'Engineering')!;
  const movingFolder = getChildren(tree, sourceFolder.id).find((node) => node.kind === 'folder')!;

  it('allows moving a folder into another valid folder', () => {
    const moved = moveNodes(tree, [movingFolder.id], targetFolder.id);
    expect(getNode(moved, movingFolder.id).parentId).toBe(targetFolder.id);
    expect(getNode(moved, targetFolder.id).childrenIds.includes(movingFolder.id)).toBe(true);
  });

  it('allows moving a file into another valid folder', () => {
    const movingFile = getChildren(tree, tree.massiveInboxId).find((node) => node.kind === 'file')!;
    const moved = moveNodes(tree, [movingFile.id], targetFolder.id);

    expect(getNode(moved, movingFile.id).parentId).toBe(targetFolder.id);
    expect(getNode(moved, targetFolder.id).childrenIds.includes(movingFile.id)).toBe(true);
    expect(getNode(moved, tree.massiveInboxId).childrenIds.includes(movingFile.id)).toBe(false);
  });

  it('blocks moving a folder into itself or its descendant', () => {
    const descendant = getChildren(tree, movingFolder.id).find((node) => node.kind === 'folder')!;
    expect(canMoveNode(tree, movingFolder.id, movingFolder.id)).toBe(false);
    expect(isDescendant(tree, descendant.id, movingFolder.id)).toBe(true);
    expect(canMoveNode(tree, movingFolder.id, descendant.id)).toBe(false);
  });
});
