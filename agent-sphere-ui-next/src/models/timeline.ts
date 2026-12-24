import {
  BACKGROUND_PROMPT_SOURCE,
  HIDDEN_RUN_STATUS_STATES,
  INTERNAL_TOOL_NAMES,
  RUN_STATUS_SUBTYPE,
  TIMELINE_KIND,
} from '@/constants/timeline';

export interface TimelineRow {
  seq?: number | null;
  id?: number | null;
  localKey?: string | null;
  optimistic?: boolean;
  kind?: string | null;
  type?: string | null;
  state?: string | null;
  title?: string | null;
  content?: Record<string, any> | null;
  [key: string]: any;
}

export interface TimelinePage {
  rows?: TimelineRow[] | null;
  hasMore?: boolean | null;
  oldestSeq?: number | null;
  newestSeq?: number | null;
}

function finiteSeq(row: TimelineRow | null | undefined): number | null {
  if (row?.seq === null || row?.seq === undefined) return null;
  const value = Number(row.seq);
  return Number.isFinite(value) ? value : null;
}

export function compareTimelineRows(a: TimelineRow, b: TimelineRow): number {
  const seqA = finiteSeq(a);
  const seqB = finiteSeq(b);
  if (seqA != null && seqB != null) return seqA - seqB;
  if (seqA != null) return -1;
  if (seqB != null) return 1;
  return 0;
}

export function rowKind(row: any): string {
  return String(row?.kind || row?.type || '');
}

export function rowState(row: any): string {
  if (rowKind(row) === TIMELINE_KIND.RUN_STATUS) {
    return String(row?.state ?? row?.content?.state ?? '');
  }
  return String(row?.content?.state ?? row?.state ?? row?.status ?? '');
}

export function rowText(row: any): string {
  const content = row?.content || {};
  const value =
    content.text ??
    content.reply ??
    content.response ??
    content.replyContent ??
    content.content ??
    content.message ??
    row?.text;
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export interface TimelineImageRef {
  fileKey?: string;
  contentType?: string;
  url?: string;
}

export function rowImages(row: any): TimelineImageRef[] {
  const images = row?.content?.images;
  if (!Array.isArray(images)) return [];
  const result: TimelineImageRef[] = [];
  for (const image of images) {
    if (typeof image === 'string' && image) {
      if (/^https?:\/\//i.test(image)) {
        result.push({ url: image });
      } else {
        result.push({ fileKey: image });
      }
    } else if (image && typeof image === 'object') {
      const fileKey =
        typeof image.fileKey === 'string' && image.fileKey
          ? image.fileKey
          : undefined;
      const url =
        typeof image.url === 'string' && image.url ? image.url : undefined;
      const contentType =
        typeof image.contentType === 'string' ? image.contentType : undefined;
      if (fileKey) {
        result.push({
          fileKey,
          contentType,
          ...(url ? { url } : {}),
        });
      } else if (url) {
        result.push({
          url,
          ...(contentType ? { contentType } : {}),
        });
      }
    }
  }
  return result;
}

export function isInternalToolRow(row: any): boolean {
  if (rowKind(row) !== TIMELINE_KIND.TOOL) return false;
  const toolName = row?.content?.toolName;
  return typeof toolName === 'string' && INTERNAL_TOOL_NAMES.has(toolName);
}

export function isBackgroundPromptRow(row: any): boolean {
  return (
    rowKind(row) === TIMELINE_KIND.USER &&
    String(row?.content?.promptSource || '').toUpperCase() ===
      BACKGROUND_PROMPT_SOURCE
  );
}

export function isHiddenWaitRunStatusRow(row: any): boolean {
  if (rowKind(row) !== TIMELINE_KIND.RUN_STATUS) return false;
  const state = String(row?.state ?? row?.content?.state ?? '').toUpperCase();
  if (!HIDDEN_RUN_STATUS_STATES.has(state)) return false;
  const subtype = String(row?.subtype ?? '').toUpperCase();
  return subtype !== RUN_STATUS_SUBTYPE.LLM_RETRY;
}

export function visibleTimelineRows(rows: any[]): any[] {
  return rows.filter(
    (row) =>
      !isInternalToolRow(row) &&
      !isBackgroundPromptRow(row) &&
      !isHiddenWaitRunStatusRow(row),
  );
}

export function timelineRowKey(row: any, index: number): string {
  if (row?.seq !== undefined && row?.seq !== null) return `seq-${row.seq}`;
  if (row?.localKey !== undefined && row?.localKey !== null)
    return `local-${row.localKey}`;
  if (row?.id !== undefined && row?.id !== null) return `id-${row.id}`;
  return `row-${index}`;
}

export function highestTimelineSeq(
  rows: TimelineRow[] | null | undefined,
): number | undefined {
  let highest: number | undefined;
  for (const row of rows ?? []) {
    const seq = finiteSeq(row);
    if (seq != null && (highest === undefined || seq > highest)) highest = seq;
  }
  return highest;
}

export function mergeTimelineRow(
  existing: TimelineRow,
  incoming: TimelineRow,
): TimelineRow {
  const hasExistingContent =
    existing.content &&
    typeof existing.content === 'object' &&
    Object.keys(existing.content).length > 0;
  const hasIncomingContent =
    incoming.content &&
    typeof incoming.content === 'object' &&
    Object.keys(incoming.content).length > 0;
  const content =
    hasExistingContent || hasIncomingContent
      ? {
          ...(existing.content || {}),
          ...(hasIncomingContent ? incoming.content : {}),
        }
      : incoming.content;
  return {
    ...existing,
    ...incoming,
    ...(content !== undefined ? { content } : {}),
  };
}

export function mergeTimelinePages(
  pages: TimelinePage[],
  incomingRows: TimelineRow[],
): TimelinePage[] {
  if (!pages.length || !incomingRows.length) return pages;
  const incomingBySeq = new Map<number, TimelineRow>();
  for (const row of incomingRows) {
    const seq = finiteSeq(row);
    if (seq != null) incomingBySeq.set(seq, row);
  }
  if (!incomingBySeq.size) return pages;

  const existingSeqs = new Set<number>();
  for (const page of pages) {
    for (const row of page.rows ?? []) {
      const seq = finiteSeq(row);
      if (seq != null) existingSeqs.add(seq);
    }
  }
  const additions = [...incomingBySeq.entries()]
    .filter(([seq]) => !existingSeqs.has(seq))
    .map(([, row]) => row)
    .sort(compareTimelineRows);

  let pagesChanged = false;
  const nextPages = pages.map((page, index) => {
    const rows = page.rows ?? [];
    let rowsChanged = false;
    const nextRows = rows.map((row) => {
      const seq = finiteSeq(row);
      if (seq == null) return row;
      const incoming = incomingBySeq.get(seq);
      if (!incoming) return row;
      rowsChanged = true;
      return mergeTimelineRow(row, incoming);
    });
    let mergedRows = nextRows;
    if (index === 0 && additions.length) {
      mergedRows = [...nextRows, ...additions].sort(compareTimelineRows);
      rowsChanged = true;
    }
    if (!rowsChanged) return page;
    pagesChanged = true;
    const seqs = mergedRows
      .map(finiteSeq)
      .filter((seq): seq is number => seq != null);
    return {
      ...page,
      rows: mergedRows,
      ...(index === 0 && seqs.length
        ? {
            oldestSeq: page.oldestSeq ?? Math.min(...seqs),
            newestSeq: Math.max(...seqs),
          }
        : {}),
    };
  });
  return pagesChanged ? nextPages : pages;
}

export function flattenTimelinePages(
  pages: TimelinePage[] | null | undefined,
): TimelineRow[] {
  const bySeq = new Map<number, TimelineRow>();
  const unsequenced: TimelineRow[] = [];
  for (const page of pages ?? []) {
    for (const row of page?.rows ?? []) {
      const seq = finiteSeq(row);
      if (seq == null) {
        unsequenced.push(row);
      } else if (!bySeq.has(seq)) {
        bySeq.set(seq, row);
      }
    }
  }
  const sequenced = [...bySeq.values()].sort(
    (a, b) => Number(a.seq) - Number(b.seq),
  );
  return [...sequenced, ...unsequenced];
}
