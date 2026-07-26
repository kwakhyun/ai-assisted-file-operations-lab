import { QueueFileInput } from '../types';

interface WebkitFileSystemEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
}

interface WebkitFileSystemFileEntry extends WebkitFileSystemEntry {
  file: (successCallback: (file: File) => void, errorCallback?: (error: Error) => void) => void;
}

interface WebkitFileSystemDirectoryEntry extends WebkitFileSystemEntry {
  createReader: () => {
    readEntries: (
      successCallback: (entries: WebkitFileSystemEntry[]) => void,
      errorCallback?: (error: Error) => void
    ) => void;
  };
}

interface DataTransferItemWithEntry {
  webkitGetAsEntry?: () => WebkitFileSystemEntry | null;
}

export function filesFromFileList(fileList: FileList | null): QueueFileInput[] {
  if (!fileList) {
    return [];
  }

  return Array.from(fileList).map((file) => ({
    file,
    relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
  }));
}

function readFileEntry(entry: WebkitFileSystemFileEntry, pathPrefix: string) {
  return new Promise<QueueFileInput>((resolve, reject) => {
    entry.file(
      (file) =>
        resolve({
          file,
          relativePath: `${pathPrefix}${file.name}`
        }),
      reject
    );
  });
}

function readDirectoryEntries(entry: WebkitFileSystemDirectoryEntry) {
  const reader = entry.createReader();

  return new Promise<WebkitFileSystemEntry[]>((resolve, reject) => {
    const entries: WebkitFileSystemEntry[] = [];

    const readBatch = () => {
      reader.readEntries((batch) => {
        if (batch.length === 0) {
          resolve(entries);
          return;
        }

        entries.push(...batch);
        readBatch();
      }, reject);
    };

    readBatch();
  });
}

async function traverseEntry(
  entry: WebkitFileSystemEntry,
  pathPrefix = ''
): Promise<QueueFileInput[]> {
  if (entry.isFile) {
    return [await readFileEntry(entry as WebkitFileSystemFileEntry, pathPrefix)];
  }

  if (!entry.isDirectory) {
    return [];
  }

  const directory = entry as WebkitFileSystemDirectoryEntry;
  const nextPrefix = `${pathPrefix}${entry.name}/`;
  const entries = await readDirectoryEntries(directory);
  const nested = await Promise.all(entries.map((child) => traverseEntry(child, nextPrefix)));
  return nested.flat();
}

export async function filesFromDataTransfer(dataTransfer: DataTransfer) {
  const items = Array.from(dataTransfer.items);

  if (items.length === 0) {
    return filesFromFileList(dataTransfer.files);
  }

  const collected = await Promise.all(
    items.map(async (item) => {
      const entry = (item as unknown as DataTransferItemWithEntry).webkitGetAsEntry?.();
      if (entry) {
        return traverseEntry(entry);
      }

      const file = item.kind === 'file' ? item.getAsFile() : null;
      return file ? [{ file, relativePath: file.name }] : [];
    })
  );

  return collected.flat();
}
