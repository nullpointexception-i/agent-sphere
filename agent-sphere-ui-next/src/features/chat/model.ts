import { APPROVAL_SCOPE, TOOL_APPROVAL_DECISION } from '@/constants/status';
import { DOCK_LAYOUT } from '@/constants/ui';
import {
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_TYPE_SET,
  CHAT_DEVICE_AUTO_VALUE,
  CLARIFICATION_CANCELLED,
  CLARIFICATION_CONFIRMED,
  CLARIFICATION_RESPONSE_DISMISSED,
  CLARIFICATION_TYPE_CONFIRM,
} from './constants';

export interface ComposerAttachment {
  fileKey: string;
  name: string;
  contentType?: string;
  previewUrl?: string;
}

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
  providerName?: string;
  modelName?: string;
}

export interface LocalizedToolFields {
  displayNameEn?: unknown;
  displayNameCn?: unknown;
  displayName?: unknown;
  title?: unknown;
  name?: unknown;
  toolName?: unknown;
  toolRef?: unknown;
}

export interface ClarificationOption {
  value: string;
  label: string;
}

function firstNonEmpty(values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value;
  }
  return '';
}

export function isEnglishLocale(locale?: string | null): boolean {
  return Boolean(locale?.toLowerCase().startsWith('en'));
}

export function localizedToolName(
  locale: string | undefined,
  input: LocalizedToolFields | null | undefined,
): string {
  if (!input) return '';
  const values = isEnglishLocale(locale)
    ? [
        input.displayNameEn,
        input.displayName,
        input.displayNameCn,
        input.title,
        input.name,
        input.toolName,
        input.toolRef,
      ]
    : [
        input.displayNameCn,
        input.displayName,
        input.displayNameEn,
        input.title,
        input.name,
        input.toolName,
        input.toolRef,
      ];
  return firstNonEmpty(values);
}

export function parsePositiveInt(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(num) || num <= 0) return undefined;
  return num;
}

export function isPendingApprovalCall(call: any): boolean {
  if (!call) return false;
  return call.pending !== false && call.pending !== 'false';
}

export function pendingApprovalCalls(approval: any): any[] {
  if (!approval || !Array.isArray(approval.toolCalls)) return [];
  return approval.toolCalls.filter(isPendingApprovalCall);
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
    return all.filter((item) => item !== TOOL_APPROVAL_DECISION.ALLOW_SESSION);
  }
  return [TOOL_APPROVAL_DECISION.DENY, TOOL_APPROVAL_DECISION.ALLOW_ONCE];
}

export function defaultApprovalDecision(): string {
  return TOOL_APPROVAL_DECISION.DENY;
}

export function clampDockWidth(value: number, viewportWidth: number): number {
  const ratioMax = Math.max(1, viewportWidth) * DOCK_LAYOUT.MAX_RATIO;
  const max = Math.max(
    DOCK_LAYOUT.MIN_WIDTH,
    Math.min(DOCK_LAYOUT.MAX_WIDTH, ratioMax),
  );
  const safeValue = Number.isFinite(value) ? value : DOCK_LAYOUT.DEFAULT_WIDTH;
  return Math.min(max, Math.max(DOCK_LAYOUT.MIN_WIDTH, safeValue));
}

/** Minimum width reserved for the chat column while the browser dock is open. */
export const BROWSER_DOCK_MIN_CHAT_WIDTH = 320;

/** Browser docks can expand further than observability docks so the page gets room. */
export function clampBrowserDockWidth(
  value: number,
  viewportWidth: number,
): number {
  const viewport = Math.max(1, viewportWidth);
  const max = Math.max(
    DOCK_LAYOUT.MIN_WIDTH,
    viewport - BROWSER_DOCK_MIN_CHAT_WIDTH,
  );
  const safeValue = Number.isFinite(value) ? value : DOCK_LAYOUT.DEFAULT_WIDTH;
  return Math.min(max, Math.max(DOCK_LAYOUT.MIN_WIDTH, safeValue));
}

export function validateChatAttachment(
  file: { type?: string | null; size?: number | null } | null | undefined,
): 'ok' | 'type' | 'size' {
  const type = String(file?.type || '').toLowerCase();
  if (!CHAT_ATTACHMENT_TYPE_SET.has(type)) return 'type';
  if (typeof file?.size === 'number' && file.size > CHAT_ATTACHMENT_MAX_BYTES) {
    return 'size';
  }
  return 'ok';
}

export function deviceSelectValue(id?: number | null): number {
  return id ?? CHAT_DEVICE_AUTO_VALUE;
}

export function parseDeviceSelectValue(
  value?: number | string | null,
): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num === CHAT_DEVICE_AUTO_VALUE) return undefined;
  return num;
}

export function parseClarificationOptions(raw: unknown): ClarificationOption[] {
  let source = raw;
  if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch {
      source = [];
    }
  }
  if (!Array.isArray(source)) return [];
  const result: ClarificationOption[] = [];
  for (const item of source) {
    if (typeof item === 'string' || typeof item === 'number') {
      const value = String(item);
      if (value) result.push({ value, label: value });
      continue;
    }
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const value = record.value ?? record.id ?? record.key;
      if (value === undefined || value === null) continue;
      const label = record.label ?? record.text ?? record.name ?? value;
      result.push({ value: String(value), label: String(label ?? value) });
    }
  }
  return result;
}

export function buildClarificationOptions(
  item: { type?: string | null; options?: unknown } | null | undefined,
  confirmLabel: string,
  cancelLabel: string,
): ClarificationOption[] {
  if (String(item?.type || '').toLowerCase() === CLARIFICATION_TYPE_CONFIRM) {
    return [
      { value: CLARIFICATION_CONFIRMED, label: confirmLabel },
      { value: CLARIFICATION_CANCELLED, label: cancelLabel },
    ];
  }
  return parseClarificationOptions(item?.options);
}

export function isHistoryUpNavigationAllowed(
  input: string,
  selectionStart: number | null | undefined,
  selectionEnd: number | null | undefined,
): boolean {
  if (!input) return true;
  return selectionStart === 0 && (selectionEnd ?? selectionStart) === 0;
}

export interface ClarificationResponseView {
  selected: string[];
  text: string;
  dismissed: boolean;
}

export function parseClarificationResponse(
  raw: unknown,
): ClarificationResponseView {
  let selected: string[] = [];
  let text = '';
  let dismissed = false;
  if (raw === null || raw === undefined || raw === '') {
    return { selected, text, dismissed };
  }
  if (typeof raw === 'string') {
    if (raw.includes(CLARIFICATION_RESPONSE_DISMISSED)) {
      dismissed = true;
      return { selected, text, dismissed };
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray((parsed as Record<string, unknown>).selected)) {
          selected = (
            (parsed as Record<string, unknown>).selected as unknown[]
          ).map(String);
        }
        const parsedText = (parsed as Record<string, unknown>).text;
        if (typeof parsedText === 'string') text = parsedText;
      } else if (typeof parsed === 'string') {
        text = parsed;
      }
      return { selected, text, dismissed };
    } catch {
      text = raw;
      return { selected, text, dismissed };
    }
  }
  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    if (Array.isArray(record.selected)) selected = record.selected.map(String);
    if (typeof record.text === 'string') text = record.text;
  }
  return { selected, text, dismissed };
}
