import {
  INPUT_MESSAGE_STATUS,
  TIMELINE_KIND,
  TIMELINE_STATE,
} from '@/constants/timeline';
import { ACTIVE_INPUT_MODE } from '@/constants/status';
import { rowKind, rowState, type TimelineRow } from '@/models/timeline';

export const PENDING_INPUT_STATUS = {
  PENDING: 'pending',
  DELIVERING: 'delivering',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;

export type PendingInputStatus =
  (typeof PENDING_INPUT_STATUS)[keyof typeof PENDING_INPUT_STATUS];

export const PENDING_INPUT_LABEL_KEYS: Record<PendingInputStatus, string> = {
  [PENDING_INPUT_STATUS.PENDING]: 'chat.pendingInput.pending',
  [PENDING_INPUT_STATUS.DELIVERING]: 'chat.pendingInput.delivering',
  [PENDING_INPUT_STATUS.FAILED]: 'chat.pendingInput.failed',
  [PENDING_INPUT_STATUS.CANCELLED]: 'chat.pendingInput.cancelled',
};

export const PENDING_INPUT_TONES: Record<PendingInputStatus, string> = {
  [PENDING_INPUT_STATUS.PENDING]: 'blue',
  [PENDING_INPUT_STATUS.DELIVERING]: 'amber',
  [PENDING_INPUT_STATUS.FAILED]: 'red',
  [PENDING_INPUT_STATUS.CANCELLED]: '',
};

export interface PendingInputView {
  status: PendingInputStatus;
  statusLabelKey: string;
  statusTone: string;
  modeLabelKey: string;
  withdrawable: boolean;
  messageId?: string;
}

function inputTimelineState(inputStatus: string, row: TimelineRow): string {
  switch (inputStatus) {
    case INPUT_MESSAGE_STATUS.CONSUMED:
      return TIMELINE_STATE.COMPLETED;
    case INPUT_MESSAGE_STATUS.WITHDRAWN:
    case INPUT_MESSAGE_STATUS.CANCELLED:
      return TIMELINE_STATE.CANCELLED;
    case INPUT_MESSAGE_STATUS.FAILED:
      return TIMELINE_STATE.FAILED;
    case INPUT_MESSAGE_STATUS.DISPATCHING:
    case INPUT_MESSAGE_STATUS.IN_PROGRESS:
      return TIMELINE_STATE.IN_PROGRESS;
    case INPUT_MESSAGE_STATUS.PENDING:
      return TIMELINE_STATE.PENDING;
    default:
      return rowState(row).toUpperCase();
  }
}

function pendingStatusFor(state: string): PendingInputStatus {
  if (state === TIMELINE_STATE.FAILED) return PENDING_INPUT_STATUS.FAILED;
  if (state === TIMELINE_STATE.PENDING) return PENDING_INPUT_STATUS.PENDING;
  if (state === TIMELINE_STATE.IN_PROGRESS) {
    return PENDING_INPUT_STATUS.DELIVERING;
  }
  return PENDING_INPUT_STATUS.CANCELLED;
}

/** Resolve the pending-input controls for a user timeline row. */
export function resolvePendingInputView(
  row: TimelineRow | null | undefined,
): PendingInputView | null {
  if (!row || rowKind(row) !== TIMELINE_KIND.USER) return null;
  const content = row?.content || {};
  const rawStatus = String(content.inputStatus || '').toUpperCase();
  if (!rawStatus) return null;
  const state = inputTimelineState(rawStatus, row);
  if (!state || state === TIMELINE_STATE.COMPLETED) return null;
  const status = pendingStatusFor(state);
  const messageId =
    typeof content.messageId === 'string' && content.messageId
      ? content.messageId
      : undefined;
  return {
    status,
    statusLabelKey: PENDING_INPUT_LABEL_KEYS[status],
    statusTone: PENDING_INPUT_TONES[status],
    modeLabelKey:
      String(content.mode || '').toUpperCase() === ACTIVE_INPUT_MODE.INTERRUPT
        ? 'chat.activeInputModeInterrupt'
        : 'chat.activeInputModeAppend',
    withdrawable: status === PENDING_INPUT_STATUS.PENDING && Boolean(messageId),
    messageId,
  };
}
