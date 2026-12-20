import { APPROVAL_SCOPE, TOOL_APPROVAL_DECISION } from '@/constants/status';
import {
  COLLAB_CARD_ARGS_MAX_LENGTH,
  COLLAB_CARD_MAX_OPTIONS,
  COLLAB_CARD_MAX_TOOL_CALLS,
  COLLAB_CARD_STATUS,
  COLLAB_CARD_TYPE,
  IM_MESSAGE_TYPE,
} from './constants';
import type { ImMessage } from './model';

export interface CollabCardToolCall {
  callId?: string;
  toolName?: string;
  displayName?: string;
  action?: string;
  arguments?: unknown;
  approvalScope?: string;
  pending?: boolean | string;
  [key: string]: unknown;
}

export interface CollabCardView {
  cardType?: string;
  title?: string;
  description?: string;
  status?: string;
  summary?: string;
  inputId?: string;
  multiple?: boolean;
  options?: unknown;
  toolCalls?: CollabCardToolCall[];
  answer?: { answer?: unknown } | string | null;
  decisions?: Array<{ callId?: string; decision?: string }>;
  respondedBy?: string;
  respondedAt?: string;
  workItemId?: number;
  [key: string]: unknown;
}

export interface CollabClarificationOption {
  value: string;
  label: string;
}

export type CollabCardStatusTone = 'pending' | 'done' | 'failed' | 'blocked';

const CARD_STATUS_LABEL_KEYS: Record<string, string> = {
  [COLLAB_CARD_STATUS.PENDING]: 'collab.card.status.pending',
  [COLLAB_CARD_STATUS.ANSWERED]: 'collab.card.status.answered',
  [COLLAB_CARD_STATUS.CANCELLED]: 'collab.card.status.cancelled',
  [COLLAB_CARD_STATUS.QUEUED]: 'collab.card.status.queued',
  [COLLAB_CARD_STATUS.DISPATCHING]: 'collab.card.status.dispatching',
  [COLLAB_CARD_STATUS.RUNNING]: 'collab.card.status.running',
  [COLLAB_CARD_STATUS.WAITING]: 'collab.card.status.waiting',
  [COLLAB_CARD_STATUS.COMPLETED]: 'collab.card.status.completed',
  [COLLAB_CARD_STATUS.DONE]: 'collab.card.status.done',
  [COLLAB_CARD_STATUS.FAILED]: 'collab.card.status.failed',
  [COLLAB_CARD_STATUS.BLOCKED]: 'collab.card.status.blocked',
};

const DECISION_LABEL_KEYS: Record<string, string> = {
  [TOOL_APPROVAL_DECISION.DENY]: 'collab.card.decision.deny',
  [TOOL_APPROVAL_DECISION.ALLOW_ONCE]: 'collab.card.decision.allowOnce',
  [TOOL_APPROVAL_DECISION.ALLOW_RUN]: 'collab.card.decision.allowRun',
  [TOOL_APPROVAL_DECISION.ALLOW_SESSION]: 'collab.card.decision.allowSession',
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function parseCardContent(
  message?: ImMessage | null,
): CollabCardView | null {
  if (!message) return null;
  let content: unknown = message.content;
  if (typeof content === 'string') {
    const text = content.trim();
    if (!text) return null;
    try {
      content = JSON.parse(text);
    } catch {
      return null;
    }
  }
  const record = asRecord(content);
  if (!record) return null;
  if (
    typeof record.cardType === 'string' &&
    record.cardType.trim().length > 0
  ) {
    return record as CollabCardView;
  }
  if (message.type === IM_MESSAGE_TYPE.CARD) {
    return record as CollabCardView;
  }
  return null;
}

export function isRouterInputCard(card?: CollabCardView | null): boolean {
  return (
    card?.cardType === COLLAB_CARD_TYPE.ROUTER_APPROVAL ||
    card?.cardType === COLLAB_CARD_TYPE.ROUTER_CLARIFICATION
  );
}

export function cardStatusLabelId(status?: string): string {
  const normalized = (status || '').toUpperCase();
  return CARD_STATUS_LABEL_KEYS[normalized] || 'collab.card.status.unknown';
}

export function cardStatusTone(status?: string): CollabCardStatusTone {
  const normalized = (status || '').toUpperCase();
  if (
    normalized === COLLAB_CARD_STATUS.ANSWERED ||
    normalized === COLLAB_CARD_STATUS.COMPLETED ||
    normalized === COLLAB_CARD_STATUS.DONE
  ) {
    return 'done';
  }
  if (
    normalized === COLLAB_CARD_STATUS.FAILED ||
    normalized === COLLAB_CARD_STATUS.CANCELLED
  ) {
    return 'failed';
  }
  if (normalized === COLLAB_CARD_STATUS.BLOCKED) return 'blocked';
  return 'pending';
}

export function decisionLabelId(decision: string): string {
  return DECISION_LABEL_KEYS[decision] || decision;
}

export function parseToolCalls(
  card?: CollabCardView | null,
): CollabCardToolCall[] {
  if (!card || !Array.isArray(card.toolCalls)) return [];
  return card.toolCalls
    .filter((call): call is CollabCardToolCall => Boolean(asRecord(call)))
    .slice(0, COLLAB_CARD_MAX_TOOL_CALLS);
}

export function isPendingApprovalCall(
  call?: CollabCardToolCall | null,
): boolean {
  if (!call) return false;
  return call.pending !== false && call.pending !== 'false';
}

export function approvalDecisionOptions(scope?: string): string[] {
  const all = [
    TOOL_APPROVAL_DECISION.DENY,
    TOOL_APPROVAL_DECISION.ALLOW_ONCE,
    TOOL_APPROVAL_DECISION.ALLOW_RUN,
    TOOL_APPROVAL_DECISION.ALLOW_SESSION,
  ];
  if (scope === APPROVAL_SCOPE.SESSION) return all;
  if (scope === APPROVAL_SCOPE.RUN) {
    return all.filter(
      (decision) => decision !== TOOL_APPROVAL_DECISION.ALLOW_SESSION,
    );
  }
  return [TOOL_APPROVAL_DECISION.DENY, TOOL_APPROVAL_DECISION.ALLOW_ONCE];
}

export function toolCallName(call: CollabCardToolCall): string {
  return call.displayName || call.toolName || call.callId || '';
}

export function toolCallArgsLabel(call: CollabCardToolCall): string {
  if (call.arguments === undefined || call.arguments === null) return '';
  const text =
    typeof call.arguments === 'string'
      ? call.arguments
      : JSON.stringify(call.arguments);
  if (!text) return '';
  return text.length > COLLAB_CARD_ARGS_MAX_LENGTH
    ? `${text.slice(0, COLLAB_CARD_ARGS_MAX_LENGTH)}...`
    : text;
}

export function parseDecisions(
  card?: CollabCardView | null,
): Record<string, string> {
  const map: Record<string, string> = {};
  if (!card || !Array.isArray(card.decisions)) return map;
  for (const row of card.decisions) {
    if (row?.callId && row?.decision) {
      map[row.callId] = row.decision;
    }
  }
  return map;
}

export function parseClarificationAnswer(
  card?: CollabCardView | null,
): string | null {
  const answer = card?.answer;
  if (typeof answer === 'string') return answer || null;
  const record = asRecord(answer);
  if (record && typeof record.answer === 'string' && record.answer) {
    return record.answer;
  }
  return null;
}

function optionText(option: unknown): string | null {
  if (typeof option === 'string') return option.trim() || null;
  if (typeof option === 'number') return String(option);
  const record = asRecord(option);
  if (!record) return null;
  for (const key of ['label', 'value', 'text', 'option']) {
    if (typeof record[key] === 'string' && (record[key] as string).trim()) {
      return (record[key] as string).trim();
    }
  }
  return null;
}

export function parseClarificationOptions(
  raw: unknown,
): CollabClarificationOption[] {
  let source = raw;
  if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch {
      source = [];
    }
  }
  if (!Array.isArray(source)) return [];
  const seen = new Set<string>();
  const options: CollabClarificationOption[] = [];
  for (const item of source) {
    const text = optionText(item);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    options.push({ value: text, label: text });
    if (options.length >= COLLAB_CARD_MAX_OPTIONS) break;
  }
  return options;
}
