import { TIMELINE_KIND } from '@/constants/timeline';
import {
  rowImages,
  rowKind,
  rowText,
  type TimelineRow,
} from '@/models/timeline';

export const OPTIMISTIC_MESSAGE_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
} as const;

export type OptimisticMessageStatus =
  (typeof OPTIMISTIC_MESSAGE_STATUS)[keyof typeof OPTIMISTIC_MESSAGE_STATUS];

export interface OptimisticAttachment {
  fileKey: string;
  contentType?: string;
}

export interface OptimisticUserMessage {
  id: string;
  sessionId?: number;
  text: string;
  attachments: OptimisticAttachment[];
  baselineSeq?: number;
  status: OptimisticMessageStatus;
  runId?: number;
  messageId?: string;
  timelineSeq?: number;
  createdAt: number;
}

function finiteSeq(row: TimelineRow | null | undefined): number | null {
  if (row?.seq === null || row?.seq === undefined) return null;
  const value = Number(row.seq);
  return Number.isFinite(value) ? value : null;
}

function attachmentSignature(
  items: Array<{ fileKey?: string; url?: string }>,
): string {
  return items
    .map((item) => item.fileKey || item.url || '')
    .sort()
    .join('|');
}

export function isOptimisticMessageMatched(
  message: OptimisticUserMessage,
  rows: TimelineRow[] | null | undefined,
): boolean {
  for (const row of rows ?? []) {
    if (rowKind(row) !== TIMELINE_KIND.USER) continue;
    const rowSeq = finiteSeq(row);
    if (
      message.timelineSeq != null &&
      rowSeq != null &&
      rowSeq === Number(message.timelineSeq)
    ) {
      return true;
    }
    if (
      message.runId != null &&
      row.runId != null &&
      Number(row.runId) === Number(message.runId)
    ) {
      return true;
    }
    if (
      message.messageId &&
      (row?.content?.messageId === message.messageId ||
        row?.refInputMessageId === message.messageId)
    ) {
      return true;
    }
    if (message.baselineSeq != null) {
      if (rowSeq == null || rowSeq <= message.baselineSeq) continue;
    }
    if (rowText(row).trim() !== message.text.trim()) continue;
    const rowSignature = attachmentSignature(rowImages(row));
    const messageSignature = attachmentSignature(message.attachments);
    if (messageSignature && rowSignature !== messageSignature) continue;
    return true;
  }
  return false;
}

export function removeSettledOptimisticMessages(
  messages: OptimisticUserMessage[],
  rows: TimelineRow[] | null | undefined,
): OptimisticUserMessage[] {
  if (!messages.length) return messages;
  const next = messages.filter(
    (message) => !isOptimisticMessageMatched(message, rows),
  );
  return next.length === messages.length ? messages : next;
}

function optimisticTimelineRow(message: OptimisticUserMessage): TimelineRow {
  return {
    localKey: message.id,
    seq: message.timelineSeq,
    runId: message.runId,
    kind: TIMELINE_KIND.USER,
    state: message.status,
    title: message.text,
    content: {
      text: message.text,
      images: message.attachments.map((item) => ({
        fileKey: item.fileKey,
        contentType: item.contentType,
      })),
    },
    optimistic: true,
  };
}

/**
 * Merge optimistic user rows with the persisted timeline without ever moving a
 * locally submitted message below newer persisted rows (especially assistant
 * rows produced by the same run). Rows are inserted before the first persisted
 * row whose seq is newer than the optimistic baseline seq.
 */
export function mergeOptimisticTimelineRows(
  rows: TimelineRow[] | null | undefined,
  messages: OptimisticUserMessage[],
  activeSessionId?: number,
): TimelineRow[] {
  const persisted = rows ?? [];
  const visibleOptimistic = messages
    .filter((message) => {
      if (activeSessionId == null) return message.sessionId == null;
      return (
        message.sessionId == null ||
        Number(message.sessionId) === activeSessionId
      );
    })
    .filter((message) => !isOptimisticMessageMatched(message, persisted))
    .sort((a, b) => a.createdAt - b.createdAt);
  if (!visibleOptimistic.length) return persisted;

  const result: TimelineRow[] = [];
  const inserted = new Set<string>();
  for (const row of persisted) {
    const seq = finiteSeq(row);
    for (const message of visibleOptimistic) {
      if (inserted.has(message.id)) continue;
      const baseline = message.baselineSeq ?? 0;
      if (seq != null && seq > baseline) {
        result.push(optimisticTimelineRow(message));
        inserted.add(message.id);
      }
    }
    result.push(row);
  }
  for (const message of visibleOptimistic) {
    if (!inserted.has(message.id)) result.push(optimisticTimelineRow(message));
  }
  return result;
}
