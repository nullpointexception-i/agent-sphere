export const TIMELINE_KIND = {
  USER: 'user',
  ASSISTANT: 'assistant',
  TOOL: 'tool',
  CLARIFICATION: 'clarification',
  TOOL_APPROVAL: 'tool_approval',
  SUBAGENT: 'subagent',
  COMPACTION: 'compaction',
  RUN_STATUS: 'run_status',
  ERROR: 'error',
  BACKGROUND_JOB: 'background_job',
} as const;

export const INTERNAL_TOOL_NAMES = new Set<string>([
  'builtin_12',
  'builtin_7',
  'builtin_14',
]);

export const BACKGROUND_PROMPT_SOURCE = 'BACKGROUND';

export const HIDDEN_RUN_STATUS_STATES = new Set<string>(['WAITING', 'RESUMED']);

export const RUN_STATUS_SUBTYPE = {
  LLM_RETRY: 'LLM_RETRY',
} as const;
