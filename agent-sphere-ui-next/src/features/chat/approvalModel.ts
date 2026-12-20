import { TOOL_APPROVAL_DECISION } from '@/constants/status';
import type { LocalizedToolFields } from '@/features/chat/model';
import { parseMaybeJson } from '@/features/chat/toolModel';

export type ApprovalResultTone = 'green' | 'red' | 'amber' | 'default';

export interface ApprovalResultRow {
  callId: string;
  action: string;
  toolFields: LocalizedToolFields;
  decision: string | null;
  pending: boolean;
}

function parseRecordList(raw: unknown): Array<Record<string, any>> {
  const parsed = parseMaybeJson(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is Record<string, any> =>
      Boolean(item) && typeof item === 'object' && !Array.isArray(item),
  );
}

export function parseApprovalDecisions(
  raw: unknown,
): Array<{ callId: string; decision: string }> {
  const result: Array<{ callId: string; decision: string }> = [];
  for (const item of parseRecordList(raw)) {
    const callId =
      item.callId === null || item.callId === undefined
        ? ''
        : String(item.callId).trim();
    if (!callId) continue;
    result.push({
      callId,
      decision: String(item.decision || '')
        .trim()
        .toUpperCase(),
    });
  }
  return result;
}

export function buildApprovalResultRows(
  content: Record<string, any> | null | undefined,
): ApprovalResultRow[] {
  const calls = parseRecordList(content?.toolCalls);
  const decisions = parseApprovalDecisions(content?.decisions);
  const decisionByCall = new Map<string, string>();
  for (const item of decisions) {
    if (item.decision) decisionByCall.set(item.callId, item.decision);
  }

  const rows: ApprovalResultRow[] = [];
  const seen = new Set<string>();
  for (const call of calls) {
    const callId =
      call.callId === null || call.callId === undefined
        ? ''
        : String(call.callId).trim();
    if (!callId) continue;
    const pending = call.pending !== false && call.pending !== 'false';
    const decision = decisionByCall.get(callId) ?? null;
    if (!decision && !pending) continue;
    seen.add(callId);
    rows.push({
      callId,
      action: typeof call.action === 'string' ? call.action.trim() : '',
      toolFields: {
        displayNameCn:
          typeof call.displayName === 'string' ? call.displayName : undefined,
        displayNameEn:
          typeof call.displayNameEn === 'string'
            ? call.displayNameEn
            : undefined,
        displayName:
          typeof call.displayName === 'string' ? call.displayName : undefined,
        toolName: typeof call.toolName === 'string' ? call.toolName : undefined,
        toolRef: typeof call.toolRef === 'string' ? call.toolRef : undefined,
      },
      decision,
      pending: !decision && pending,
    });
  }

  for (const item of decisions) {
    if (!item.decision || seen.has(item.callId)) continue;
    seen.add(item.callId);
    rows.push({
      callId: item.callId,
      action: '',
      toolFields: { toolName: item.callId },
      decision: item.decision,
      pending: false,
    });
  }
  return rows;
}

export function approvalDecisionTone(
  decision: string | null | undefined,
): ApprovalResultTone {
  if (!decision) return 'amber';
  return decision.toUpperCase() === TOOL_APPROVAL_DECISION.DENY
    ? 'red'
    : 'green';
}
