/** Pure SSE event -> run overview refresh mapping for the console Session panel. */

export type RunOverviewDomain = 'toolStats' | 'usage';

const TOOL_CALL_EVENTS = new Set([
  'tool_call_started',
  'tool_call_in_progress',
  'tool_call_succeeded',
  'tool_call_failed',
]);

const RUN_TERMINAL_EVENTS = new Set([
  'run_completed',
  'run_failed',
  'run_cancelled',
  'run_awaiting_user',
]);

const APPROVAL_EVENTS = new Set([
  'TOOL_APPROVAL_PENDING',
  'TOOL_APPROVAL_RESPONDED',
  'TOOL_APPROVAL_DISMISSED',
  'approval_changed',
]);

export interface RunOverviewSseInput {
  eventType?: string | null;
  subType?: string | null;
}

export function runOverviewRefreshTargets(
  input: RunOverviewSseInput,
): RunOverviewDomain[] {
  const eventType = String(input.eventType || '');
  const subType = String(input.subType || '');
  const targets = new Set<RunOverviewDomain>();
  const candidates = [eventType, subType].filter(Boolean);
  for (const candidate of candidates) {
    if (TOOL_CALL_EVENTS.has(candidate)) {
      // toolStats also carries authorizedTools, so approval/tool events refresh both views.
      targets.add('toolStats');
    }
    if (RUN_TERMINAL_EVENTS.has(candidate)) {
      targets.add('toolStats');
      targets.add('usage');
    }
    if (candidate === 'usage_updated') {
      targets.add('usage');
    }
    if (APPROVAL_EVENTS.has(candidate)) {
      targets.add('toolStats');
    }
  }
  return Array.from(targets);
}
