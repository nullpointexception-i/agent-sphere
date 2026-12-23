import type { DocumentFolderVO } from '@/services/agentSphere/documents';
import {
  DOCUMENT_TOC_FENCE_PATTERN,
  DOCUMENT_TOC_HEADING_PATTERN,
} from './constants';

export interface TocItem {
  level: number;
  text: string;
  index: number;
}

export interface FolderNode extends DocumentFolderVO {
  children: FolderNode[];
}

export interface FolderMoveOption {
  value: number;
  label: string;
  depth: number;
  systemKey?: string | null;
}

/** Extracts ATX headings (h1-h6) outside fenced code blocks. */
export function extractToc(markdown: string | undefined | null): TocItem[] {
  if (!markdown) return [];
  const items: TocItem[] = [];
  let fenced = false;
  let index = 0;
  for (const line of markdown.split(/\r?\n/)) {
    if (DOCUMENT_TOC_FENCE_PATTERN.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const match = DOCUMENT_TOC_HEADING_PATTERN.exec(line.trim());
    if (!match) continue;
    const text = match[2]
      .replace(/`([^`]*)`/g, '$1')
      .replace(/[*_~]/g, '')
      .trim();
    if (!text) continue;
    items.push({ level: match[1].length, text, index: index++ });
  }
  return items;
}

function sortFolders(left: DocumentFolderVO, right: DocumentFolderVO): number {
  return (left.sortOrder ?? 0) - (right.sortOrder ?? 0) || left.id - right.id;
}

/** Builds a parent/child tree from the flat folder list returned by the API. */
export function buildFolderTree(
  folders: DocumentFolderVO[],
  rootParentId: number | null = null,
): FolderNode[] {
  const byParent = new Map<number | null, DocumentFolderVO[]>();
  for (const folder of folders) {
    const parent = folder.parentId ?? null;
    const list = byParent.get(parent) ?? [];
    list.push(folder);
    byParent.set(parent, list);
  }
  const build = (parentId: number | null, seen: Set<number>): FolderNode[] =>
    (byParent.get(parentId) ?? [])
      .filter((folder) => !seen.has(folder.id))
      .slice()
      .sort(sortFolders)
      .map((folder) => {
        const nextSeen = new Set(seen);
        nextSeen.add(folder.id);
        return { ...folder, children: build(folder.id, nextSeen) };
      });
  return build(rootParentId, new Set<number>());
}

export function findFolder(
  folders: DocumentFolderVO[],
  folderId: number | null | undefined,
): DocumentFolderVO | undefined {
  if (folderId == null) return undefined;
  return folders.find((folder) => folder.id === folderId);
}

/** Path from the root to the folder, used for breadcrumbs. */
export function folderPath(
  folders: DocumentFolderVO[],
  folderId: number | null | undefined,
): DocumentFolderVO[] {
  if (folderId == null) return [];
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const path: DocumentFolderVO[] = [];
  let current = byId.get(folderId);
  const seen = new Set<number>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId == null ? undefined : byId.get(current.parentId);
  }
  return path;
}

/** All folder ids in a subtree, including the folder itself. */
export function descendantFolderIds(
  folders: DocumentFolderVO[],
  folderId: number,
): number[] {
  const result: number[] = [];
  const walk = (id: number, seen: Set<number>): void => {
    if (seen.has(id)) return;
    seen.add(id);
    result.push(id);
    for (const child of folders) {
      if (child.parentId === id) walk(child.id, seen);
    }
  };
  walk(folderId, new Set<number>());
  return result;
}

/** Options for "move to folder" pickers; excludes the moved subtree. */
export function folderMoveOptions(
  folders: DocumentFolderVO[],
  excludedId?: number,
): FolderMoveOption[] {
  const excluded = excludedId
    ? new Set(descendantFolderIds(folders, excludedId))
    : new Set<number>();
  const options: FolderMoveOption[] = [];
  const walk = (
    parentId: number | null,
    depth: number,
    seen: Set<number>,
  ): void => {
    for (const folder of folders
      .filter((item) => (item.parentId ?? null) === parentId)
      .slice()
      .sort(sortFolders)) {
      if (excluded.has(folder.id) || seen.has(folder.id)) continue;
      const nextSeen = new Set(seen);
      nextSeen.add(folder.id);
      options.push({
        value: folder.id,
        label: folder.name,
        depth,
        systemKey: folder.systemKey ?? null,
      });
      walk(folder.id, depth + 1, nextSeen);
    }
  };
  walk(null, 0, new Set<number>());
  return options;
}

export function isSystemFolder(
  folder: Pick<DocumentFolderVO, 'systemKey'> | null | undefined,
): boolean {
  return Boolean(folder?.systemKey);
}
