import type { FileNode, FileTree, FileType } from '../types';

const ROOT_ID = 'root';
const MASSIVE_INBOX_ID = 'folder-massive-inbox';
const BASE_TIME = Date.UTC(2026, 6, 1, 9, 0, 0);
const MB = 1024 * 1024;

const typeExtensions: Record<Exclude<FileType, 'folder'>, string[]> = {
  image: ['jpg', 'png', 'webp', 'heic'],
  document: ['pdf', 'docx', 'md', 'txt'],
  video: ['mp4', 'mov', 'mkv'],
  archive: ['zip', 'tar.gz', '7z'],
  audio: ['mp3', 'wav', 'aac'],
  code: ['tsx', 'ts', 'json', 'css'],
  spreadsheet: ['xlsx', 'csv', 'numbers'],
  other: ['bin', 'dat', 'tmp']
};

const fileTypes = Object.keys(typeExtensions) as Exclude<FileType, 'folder'>[];

function createSeededRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function pick<T>(items: readonly T[], random: () => number): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    throw new Error('Cannot pick from an empty list');
  }
  return item;
}

function pad(value: number) {
  return String(value).padStart(4, '0');
}

function modifiedAt(index: number, random: () => number) {
  const offset = Math.floor((index * 17 + random() * 120) * 60 * 60 * 1000);
  return new Date(BASE_TIME - offset).toISOString();
}

function fileSize(type: Exclude<FileType, 'folder'>, random: () => number) {
  const ranges: Record<Exclude<FileType, 'folder'>, [number, number]> = {
    image: [1, 24],
    document: [0.1, 18],
    video: [30, 1800],
    archive: [4, 900],
    audio: [3, 140],
    code: [0.01, 4],
    spreadsheet: [0.2, 80],
    other: [0.01, 300]
  };
  const [min, max] = ranges[type];
  return Math.round((min + random() * (max - min)) * MB);
}

function createNodeFactory(random: () => number) {
  const nodes: Record<string, FileNode> = {};
  let sequence = 0;

  const addNode = (node: FileNode) => {
    nodes[node.id] = node;
    if (node.parentId) {
      const parent = nodes[node.parentId];
      if (!parent) {
        throw new Error(`Missing parent node: ${node.parentId}`);
      }
      parent.childrenIds.push(node.id);
    }
    return node;
  };

  const addFolder = (parentId: string | null, name: string, depth: number, fixedId?: string) =>
    addNode({
      id: fixedId ?? `folder-${++sequence}`,
      parentId,
      kind: 'folder',
      name,
      fileType: 'folder',
      size: 0,
      modifiedAt: modifiedAt(sequence, random),
      depth,
      childrenIds: []
    });

  const addFile = (parentId: string, namePrefix: string, depth: number) => {
    const type = pick(fileTypes, random);
    const extension = pick(typeExtensions[type], random);
    const index = ++sequence;
    return addNode({
      id: `file-${index}`,
      parentId,
      kind: 'file',
      name: `${namePrefix}-${pad(index)}.${extension}`,
      fileType: type,
      size: fileSize(type, random),
      modifiedAt: modifiedAt(index, random),
      depth,
      childrenIds: []
    });
  };

  return { nodes, addFolder, addFile };
}

export function createMockFileTree(seed = 42): FileTree {
  const random = createSeededRandom(seed);
  const { nodes, addFolder, addFile } = createNodeFactory(random);

  addFolder(null, 'Atlas Drive', 0, ROOT_ID);
  const massiveInbox = addFolder(ROOT_ID, 'Massive Inbox', 1, MASSIVE_INBOX_ID);
  addFolder(ROOT_ID, 'Shared Projects', 1, 'folder-shared-projects');
  addFolder(ROOT_ID, 'Media Library', 1, 'folder-media-library');
  addFolder(ROOT_ID, 'Archive Vault', 1, 'folder-archive-vault');

  for (let index = 0; index < 10000; index += 1) {
    if (index % 37 === 0) {
      addFolder(massiveInbox.id, `Inbox Batch ${pad(index / 37 + 1)}`, 2);
      continue;
    }
    addFile(massiveInbox.id, 'inbox-file', 2);
  }

  const departments = [
    'Design',
    'Engineering',
    'Finance',
    'Marketing',
    'Operations',
    'Research',
    'Sales',
    'Legal',
    'Product',
    'Support'
  ];

  departments.forEach((department, departmentIndex) => {
    const departmentFolder = addFolder(ROOT_ID, department, 1);

    for (let projectIndex = 0; projectIndex < 10; projectIndex += 1) {
      const projectFolder = addFolder(
        departmentFolder.id,
        `${department} Project ${pad(projectIndex + 1)}`,
        2
      );

      for (let phaseIndex = 0; phaseIndex < 4; phaseIndex += 1) {
        const phaseFolder = addFolder(
          projectFolder.id,
          `Phase ${departmentIndex + 1}-${phaseIndex + 1}`,
          3
        );

        for (let fileIndex = 0; fileIndex < 12; fileIndex += 1) {
          addFile(phaseFolder.id, `${department.toLowerCase()}-asset`, 4);
        }
      }

      for (let fileIndex = 0; fileIndex < 14; fileIndex += 1) {
        addFile(projectFolder.id, `${department.toLowerCase()}-brief`, 3);
      }
    }
  });

  return {
    rootId: ROOT_ID,
    massiveInboxId: MASSIVE_INBOX_ID,
    nodes
  };
}
