export type FileKind = 'folder' | 'file';

export type FileType =
  | 'folder'
  | 'image'
  | 'document'
  | 'video'
  | 'archive'
  | 'audio'
  | 'code'
  | 'spreadsheet'
  | 'other';

export type SortKey = 'name' | 'fileType' | 'size' | 'modifiedAt';
export type SortDirection = 'asc' | 'desc';
export type ViewMode = 'list' | 'grid';
export type BrowserMode = 'flat' | 'tree';

export interface FileNode {
  id: string;
  parentId: string | null;
  kind: FileKind;
  name: string;
  fileType: FileType;
  size: number;
  modifiedAt: string;
  depth: number;
  childrenIds: string[];
}

export interface FileTree {
  rootId: string;
  massiveInboxId: string;
  nodes: Record<string, FileNode>;
}

export interface TreeRow {
  id: string;
  depth: number;
}

export interface SelectionState {
  selectedIds: Set<string>;
  lastSelectedId: string | null;
}

export interface BrowserState {
  currentFolderId: string;
  expandedIds: Set<string>;
  selectedIds: Set<string>;
  lastSelectedId: string | null;
  mode: BrowserMode;
  viewMode: ViewMode;
  searchQuery: string;
  fileTypeFilter: FileType | 'all';
  sortKey: SortKey;
  sortDirection: SortDirection;
  draggingIds: string[];
  dropTargetId: string | null;
}
