import {
  Archive,
  FileArchive,
  FileCode2,
  FileText,
  FolderOpen,
  Image,
  Music,
  Table2,
  Video
} from 'lucide-react';
import { FileType } from '../types';

export const typeIcons: Record<FileType, typeof FolderOpen> = {
  folder: FolderOpen,
  image: Image,
  document: FileText,
  video: Video,
  archive: FileArchive,
  audio: Music,
  code: FileCode2,
  spreadsheet: Table2,
  other: Archive
};
