import { TIMELINE_STATE } from '@/constants/timeline';

/** Visual action of the console composer's primary button. */
export const CHAT_COMPOSER_ACTION = {
  SEND: 'send',
  RUNNING: 'running',
  STOPPING: 'stopping',
} as const;

export type ChatComposerAction =
  (typeof CHAT_COMPOSER_ACTION)[keyof typeof CHAT_COMPOSER_ACTION];

/** Run states that still own an active run, including parked/suspended states. */
const ACTIVE_RUN_STATUSES = new Set<string>([
  TIMELINE_STATE.PENDING,
  TIMELINE_STATE.RUNNING,
  TIMELINE_STATE.WAITING,
  TIMELINE_STATE.AWAITING_USER,
]);

export interface ChatRunActivityInput {
  runStatus?: string | null;
}

/** True only while the authoritative runtime state reports an active (or parked) run. */
export function isChatRunActive(input: ChatRunActivityInput): boolean {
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
