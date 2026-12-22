import { TIMELINE_KIND } from '@/constants/timeline';
import {
  isBackgroundPromptRow,
  isHiddenWaitRunStatusRow,
  isInternalToolRow,
  rowImages,
  rowKind,
  rowText,
  type TimelineRow,
} from '@/models/timeline';
import { MESSAGE_NAV_TICK_WIDTH } from './constants';

export function messageNavTickWidth(
  index: number,
  highlightIndex: number,
): number {
  if (highlightIndex < 0) return MESSAGE_NAV_TICK_WIDTH.BASE;
  const distance = Math.abs(index - highlightIndex);
  if (!Number.isFinite(distance)) return MESSAGE_NAV_TICK_WIDTH.BASE;
  const reduction =
    Math.min(distance, MESSAGE_NAV_TICK_WIDTH.RANGE) *
    MESSAGE_NAV_TICK_WIDTH.STEP;
  return Math.max(
    MESSAGE_NAV_TICK_WIDTH.BASE,
    MESSAGE_NAV_TICK_WIDTH.HIGHLIGHT - reduction,
  );
}

function toolCallPreview(row: TimelineRow): string {
  const toolCalls = row?.content?.toolCalls;
  if (!Array.isArray(toolCalls)) return '';
  for (const call of toolCalls) {
    if (!call || typeof call !== 'object') continue;
    const name =
      call.displayName || call.toolName || call.toolRef || call.action;
    if (typeof name === 'string' && name.trim()) return name.trim();
  }
  return '';
}

export interface MessageNavTurn {
  key: string;
  seq?: number;
  runId?: number;
  userText: string;
  hasImages: boolean;
  replyText: string;
}

export interface MessageNavBox {
  key: string;
  top: number;
  bottom: number;
}

function finiteValue(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}

export function messageNavTurnKey(
  row: TimelineRow | null | undefined,
  fallbackIndex = 0,
): string {
  const runId = finiteValue(row?.runId);
  if (runId !== undefined) return `run:${runId}`;
  const seq = finiteValue(row?.seq);
  if (seq !== undefined) return `seq:${seq}`;
  const id = finiteValue(row?.id);
  if (id !== undefined) return `id:${id}`;
  return `row:${fallbackIndex}`;
}

export function markdownToPreviewText(value: string): string {
  let text = String(value ?? '').replace(/\r\n?/g, '\n');
  text = text
    .replace(/^[ \t]*```[^\n]*$/gm, '')
    .replace(
      /^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)+\|?[ \t]*\n?/gm,
      '',
    )
    .replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (_match, row: string) =>
      row
        .split('|')
        .map((cell) => cell.trim())
        .filter(Boolean)
        .join(' · '),
    )
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]{0,3}>[ \t]?/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+(?:\[[ xX]\][ \t]+)?/gm, '')
    .replace(/^[ \t]*\d+\.[ \t]+/gm, '')
    .replace(/^[ \t]*([-*_][ \t]*){3,}$/gm, '');
  return text
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function fallbackPreview(row: TimelineRow): string {
  const content = row?.content || {};
  const candidates = [
    rowText(row),
    toolCallPreview(row),
    typeof content.errorMessage === 'string' ? content.errorMessage : '',
    typeof content.description === 'string' ? content.description : '',
    typeof row.title === 'string' ? row.title : '',
    typeof content.displayName === 'string' ? content.displayName : '',
    typeof content.displayNameCn === 'string' ? content.displayNameCn : '',
    typeof content.displayNameEn === 'string' ? content.displayNameEn : '',
    typeof content.toolName === 'string' ? content.toolName : '',
  ];
  return candidates.find((value) => value.trim().length > 0)?.trim() || '';
}

export function buildMessageNavTurns(rows: TimelineRow[]): MessageNavTurn[] {
  const turns: MessageNavTurn[] = [];
  const turnByKey = new Map<string, MessageNavTurn>();

  const ensureTurn = (key: string, row: TimelineRow): MessageNavTurn => {
    const existing = turnByKey.get(key);
    if (existing) return existing;
    const turn: MessageNavTurn = {
      key,
      seq: finiteValue(row.seq),
      runId: finiteValue(row.runId),
      userText: '',
      hasImages: false,
      replyText: '',
    };
    turnByKey.set(key, turn);
    turns.push(turn);
    return turn;
  };

  rows.forEach((row, index) => {
    const kind = rowKind(row);
    const key = messageNavTurnKey(row, index);

    if (kind === TIMELINE_KIND.USER) {
      const text = rowText(row).trim();
      const hasImages = rowImages(row).length > 0;
      if (!text && !hasImages) return;
      const turn = ensureTurn(key, row);
      if (!turn.userText && text) turn.userText = text;
      turn.hasImages = turn.hasImages || hasImages;
      return;
    }

    if (kind === TIMELINE_KIND.ASSISTANT) {
      const text = rowText(row).trim();
      if (!text) return;
      const turn = ensureTurn(key, row);
      turn.replyText = text;
      return;
    }

    if (
      isInternalToolRow(row) ||
      isBackgroundPromptRow(row) ||
      isHiddenWaitRunStatusRow(row)
    ) {
      return;
    }
    const preview = fallbackPreview(row);
    if (!preview) return;
    const turn = ensureTurn(key, row);
    if (!turn.replyText) {
      turn.replyText = preview;
    }
  });

  return turns;
}

export function resolveMessageNavActiveKey(
  turns: MessageNavTurn[],
  boxes: MessageNavBox[],
  viewportTop: number,
  viewportBottom: number,
): string | undefined {
  if (!turns.length || viewportBottom <= viewportTop) {
    return undefined;
  }
  const viewportCenter = (viewportTop + viewportBottom) / 2;
  const visibleKeys = new Set<string>();
  const distanceByKey = new Map<string, number>();

  for (const box of boxes) {
    if (!box.key || box.bottom <= viewportTop || box.top >= viewportBottom) {
      continue;
    }
    visibleKeys.add(box.key);
    const distance =
      viewportCenter < box.top
        ? box.top - viewportCenter
        : viewportCenter > box.bottom
          ? viewportCenter - box.bottom
          : 0;
    const current = distanceByKey.get(box.key);
    if (current === undefined || distance < current) {
      distanceByKey.set(box.key, distance);
    }
  }

  let activeKey: string | undefined;
  let activeDistance = Number.POSITIVE_INFINITY;
  for (const turn of turns) {
    if (!visibleKeys.has(turn.key)) continue;
    const distance = distanceByKey.get(turn.key) ?? Number.POSITIVE_INFINITY;
    if (distance < activeDistance) {
      activeDistance = distance;
      activeKey = turn.key;
    }
  }
  return activeKey;
}
