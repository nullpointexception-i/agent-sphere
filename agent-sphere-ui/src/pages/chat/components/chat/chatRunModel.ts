import { TIMELINE_STATE } from '@/constants/timeline';

/** Visual action of the console composer's primary button. */
export const CHAT_COMPOSER_ACTION = {
  SEND: 'send',
  RUNNING: 'running',
  STOPPING: 'stopping',
} as const;

export type ChatComposerAction =
  (typeof CHAT_COMPOSER_ACTION)[keyof typeof CHAT_COMPOSER_ACTION];

const ACTIVE_RUN_STATUSES = new Set<string>([
  TIMELINE_STATE.PENDING,
  TIMELINE_STATE.RUNNING,
  TIMELINE_STATE.WAITING,
  TIMELINE_STATE.AWAITING_USER,
]);

export interface ChatRunActivityInput {
  /** Local send request is in flight before the authoritative state catches up. */
  sending?: boolean;
  runStatus?: string | null;
  runId?: number | string | null;
}

/** True while the session has an active run that the user can stop. */
export function isChatRunActive(input: ChatRunActivityInput): boolean {
  if (input.sending) {
    return true;
  }
  if (input.runId != null && input.runId !== '') {
    return true;
  }
  return (
    input.runStatus != null &&
    ACTIVE_RUN_STATUSES.has(String(input.runStatus).toUpperCase())
  );
}

export function resolveChatComposerAction(
  running: boolean,
  stopping: boolean,
): ChatComposerAction {
  if (stopping) {
    return CHAT_COMPOSER_ACTION.STOPPING;
  }
  return running ? CHAT_COMPOSER_ACTION.RUNNING : CHAT_COMPOSER_ACTION.SEND;
}
