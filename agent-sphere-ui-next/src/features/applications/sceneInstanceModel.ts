import { APPLICATION_STATUS, SCENE_TYPE } from '@/constants/status';

export const SCENE_INSTANCE_LIMITS = {
  systemPrompt: 20000,
  capabilitySpecs: 8000,
  instanceConfig: 8000,
} as const;

export const SCENE_INSTANCE_TEXTAREA_ROWS = 8;

export const SCENE_INSTANCE_TAB = {
  TEMPLATE: 'template',
  CAPABILITIES: 'capabilities',
} as const;

export type SceneInstanceTab =
  (typeof SCENE_INSTANCE_TAB)[keyof typeof SCENE_INSTANCE_TAB];

export const SCENE_INSTANCE_REPAIR_STATUS = {
  REPAIRED: 'REPAIRED',
  SKIPPED: 'SKIPPED',
  FAILED: 'FAILED',
} as const;

export type SceneInstanceRepairStatus =
  (typeof SCENE_INSTANCE_REPAIR_STATUS)[keyof typeof SCENE_INSTANCE_REPAIR_STATUS];

export function normalizeRepairStatus(
  status?: string | null,
): SceneInstanceRepairStatus {
  const normalized = normalizeStatusCode(status);
  if (normalized === SCENE_INSTANCE_REPAIR_STATUS.SKIPPED) {
    return SCENE_INSTANCE_REPAIR_STATUS.SKIPPED;
  }
  if (normalized === SCENE_INSTANCE_REPAIR_STATUS.FAILED) {
    return SCENE_INSTANCE_REPAIR_STATUS.FAILED;
  }
  return SCENE_INSTANCE_REPAIR_STATUS.REPAIRED;
}

export const SCENE_INSTANCE_ACTIVE_STATUSES = new Set<string>([
  'ACTIVE',
  'ENABLED',
]);

export const SCENE_INSTANCE_DISABLED_STATUSES = new Set<string>([
  'DISABLED',
  'INACTIVE',
]);

export function normalizeStatusCode(status?: string | null): string {
  return String(status ?? '')
    .trim()
    .toUpperCase();
}

export function isActiveInstanceStatus(status?: string | null): boolean {
  return SCENE_INSTANCE_ACTIVE_STATUSES.has(normalizeStatusCode(status));
}

export function isDisabledInstanceStatus(status?: string | null): boolean {
  return SCENE_INSTANCE_DISABLED_STATUSES.has(normalizeStatusCode(status));
}

export interface SceneTrainingVisibilityInput {
  bound: boolean;
  instanceId?: number | null;
  canBind: boolean;
  appStatus?: string | null;
  sceneType?: string | null;
  sceneStatus?: string | null;
}

export function isSceneTrainingAvailable(
  input: SceneTrainingVisibilityInput,
): boolean {
  return Boolean(
    input.bound &&
      input.instanceId &&
      input.canBind &&
      input.appStatus === APPLICATION_STATUS.ACTIVE &&
      input.sceneType === SCENE_TYPE.CHAT &&
      input.sceneStatus === APPLICATION_STATUS.ACTIVE,
  );
}

export const CAPABILITY_SPEC_TYPE = {
  MCP: 'mcp',
  MCP_HUB: 'mcp_hub',
  SKILL: 'skill',
  SKILL_HUB: 'skill_hub',
  CLI: 'cli',
  BUILTIN: 'builtin',
  LOCAL_TOOL: 'local_tool',
} as const;

export const CAPABILITY_SPEC_TYPE_OPTIONS = [
  CAPABILITY_SPEC_TYPE.MCP,
  CAPABILITY_SPEC_TYPE.MCP_HUB,
  CAPABILITY_SPEC_TYPE.SKILL,
  CAPABILITY_SPEC_TYPE.SKILL_HUB,
  CAPABILITY_SPEC_TYPE.CLI,
  CAPABILITY_SPEC_TYPE.BUILTIN,
] as const;

export const CAPABILITY_SPEC_TYPE_LABEL_KEYS: Record<string, string> = {
  [CAPABILITY_SPEC_TYPE.MCP]: 'apps.sceneInstance.capabilityType.mcp',
  [CAPABILITY_SPEC_TYPE.MCP_HUB]: 'apps.sceneInstance.capabilityType.mcp_hub',
  [CAPABILITY_SPEC_TYPE.SKILL]: 'apps.sceneInstance.capabilityType.skill',
  [CAPABILITY_SPEC_TYPE.SKILL_HUB]:
    'apps.sceneInstance.capabilityType.skill_hub',
  [CAPABILITY_SPEC_TYPE.CLI]: 'apps.sceneInstance.capabilityType.cli',
  [CAPABILITY_SPEC_TYPE.BUILTIN]: 'apps.sceneInstance.capabilityType.builtin',
  [CAPABILITY_SPEC_TYPE.LOCAL_TOOL]:
    'apps.sceneInstance.capabilityType.local_tool',
};

export const CAPABILITY_SPEC_TYPE_UNKNOWN_LABEL_KEY =
  'apps.sceneInstance.capabilityType.unknown';

export function capabilityTypeLabelKey(type?: string | null): string {
  const normalized = String(type ?? '')
    .trim()
    .toLowerCase();
  if (!normalized) return CAPABILITY_SPEC_TYPE_UNKNOWN_LABEL_KEY;
  return (
    CAPABILITY_SPEC_TYPE_LABEL_KEYS[normalized] ??
    CAPABILITY_SPEC_TYPE_UNKNOWN_LABEL_KEY
  );
}

export const CAPABILITY_SPEC_FIELD = {
  TYPE: 'type',
  ID: 'id',
  KEY: 'key',
  NAME: 'name',
  DISPLAY_NAME: 'displayName',
  ENABLED: 'enabled',
} as const;

export const DEFAULT_CAPABILITY_SPEC_TYPE = CAPABILITY_SPEC_TYPE.MCP;
export const CAPABILITY_SPEC_EXAMPLE = '[{"type":"mcp","key":"example"}]';
export const INSTANCE_CONFIG_EXAMPLE = '{}';
export const TEMPLATE_INSTANCE_NONE_VALUE = '';
export const SCENE_INSTANCE_INHERIT_VALUE = '';

export const JSON_INDENT = 2;

export function isPlainRecord(
  value: unknown,
): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export interface CapabilitySpecItem {
  uid: string;
  raw: Record<string, unknown>;
}

export type CapabilitySpecsParse =
  | { status: 'empty'; items: CapabilitySpecItem[]; text: string }
  | { status: 'array'; items: CapabilitySpecItem[]; text: string }
  | { status: 'legacy'; items: CapabilitySpecItem[]; text: string }
  | { status: 'invalid'; items: CapabilitySpecItem[]; text: string };

export function parseCapabilitySpecs(
  raw?: string | null,
): CapabilitySpecsParse {
  const text = raw ?? '';
  if (!text.trim()) {
    return { status: 'empty', items: [], text };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 'invalid', items: [], text };
  }
  if (!Array.isArray(parsed)) {
    return { status: 'legacy', items: [], text };
  }
  if (!parsed.every(isPlainRecord)) {
    return { status: 'legacy', items: [], text };
  }
  return {
    status: 'array',
    items: parsed.map((entry, index) => ({
      uid: `spec-${index}`,
      raw: { ...entry },
    })),
    text,
  };
}

export function capabilitySpecsFromItems(items: CapabilitySpecItem[]): string {
  return JSON.stringify(
    items.map((item) => item.raw),
    null,
    JSON_INDENT,
  );
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function capabilitySpecType(item: CapabilitySpecItem): string {
  const value = item.raw[CAPABILITY_SPEC_FIELD.TYPE];
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

export function capabilitySpecKey(item: CapabilitySpecItem): string {
  return readString(item.raw[CAPABILITY_SPEC_FIELD.KEY]);
}

export function isCapabilitySpecItemValid(item: CapabilitySpecItem): boolean {
  const type = capabilitySpecType(item).trim();
  if (!type) return false;
  const key = capabilitySpecKey(item).trim();
  const id = capabilitySpecId(item);
  return Boolean(key) || id !== null;
}

export function capabilitySpecId(item: CapabilitySpecItem): number | null {
  const value = item.raw[CAPABILITY_SPEC_FIELD.ID];
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.trunc(parsed);
  }
  return null;
}

export function capabilitySpecName(item: CapabilitySpecItem): string {
  const name = readString(item.raw[CAPABILITY_SPEC_FIELD.NAME]).trim();
  if (name) return name;
  return readString(item.raw[CAPABILITY_SPEC_FIELD.DISPLAY_NAME]).trim();
}

export function capabilitySpecEnabled(item: CapabilitySpecItem): boolean {
  const value = item.raw[CAPABILITY_SPEC_FIELD.ENABLED];
  if (value === false) return false;
  const normalized =
    typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (
    normalized === 'false' ||
    normalized === 'disabled' ||
    normalized === '0'
  ) {
    return false;
  }
  return true;
}

export function createCapabilitySpecItem(uid: string): CapabilitySpecItem {
  return {
    uid,
    raw: {
      [CAPABILITY_SPEC_FIELD.TYPE]: DEFAULT_CAPABILITY_SPEC_TYPE,
      [CAPABILITY_SPEC_FIELD.KEY]: '',
    },
  };
}

export type CapabilitySpecEditableField =
  'type' | 'key' | 'id' | 'name' | 'enabled';

export function updateCapabilitySpecItem(
  item: CapabilitySpecItem,
  field: CapabilitySpecEditableField,
  value: string | number | boolean | null,
): CapabilitySpecItem {
  const raw: Record<string, unknown> = { ...item.raw };
  if (field === CAPABILITY_SPEC_FIELD.TYPE) {
    raw[CAPABILITY_SPEC_FIELD.TYPE] = String(value ?? '');
  } else if (field === CAPABILITY_SPEC_FIELD.KEY) {
    const next = String(value ?? '');
    if (next.trim()) {
      raw[CAPABILITY_SPEC_FIELD.KEY] = next;
    } else {
      delete raw[CAPABILITY_SPEC_FIELD.KEY];
    }
  } else if (field === CAPABILITY_SPEC_FIELD.NAME) {
    const next = String(value ?? '');
    if (next.trim()) {
      raw[CAPABILITY_SPEC_FIELD.NAME] = next;
    } else {
      delete raw[CAPABILITY_SPEC_FIELD.NAME];
    }
  } else if (field === CAPABILITY_SPEC_FIELD.ID) {
    if (value === null || value === undefined || value === '') {
      delete raw[CAPABILITY_SPEC_FIELD.ID];
    } else {
      const parsed = typeof value === 'number' ? value : Number(value);
      if (Number.isFinite(parsed)) {
        raw[CAPABILITY_SPEC_FIELD.ID] = Math.trunc(parsed);
      } else {
        delete raw[CAPABILITY_SPEC_FIELD.ID];
      }
    }
  } else if (field === CAPABILITY_SPEC_FIELD.ENABLED) {
    raw[CAPABILITY_SPEC_FIELD.ENABLED] = Boolean(value);
  }
  return { ...item, raw };
}

export function removeCapabilitySpecItem(
  items: CapabilitySpecItem[],
  uid: string,
): CapabilitySpecItem[] {
  return items.filter((item) => item.uid !== uid);
}

export function nextCapabilitySpecUid(items: CapabilitySpecItem[]): string {
  const used = new Set(items.map((item) => item.uid));
  let index = items.length;
  while (used.has(`spec-${index}`)) {
    index += 1;
  }
  return `spec-${index}`;
}

export interface SamplingFieldDef {
  key: string;
  labelId: string;
  hintId?: string;
  kind: 'number' | 'integer' | 'thinking' | 'boolean' | 'text';
  min?: number;
  max?: number;
  step?: number;
}

export const SAMPLING_THINKING_VALUE = {
  ENABLED: 'enabled',
  DISABLED: 'disabled',
} as const;

export const SAMPLING_SELECT_INHERIT = '';
export const SAMPLING_SELECT_TRUE = 'true';
export const SAMPLING_SELECT_FALSE = 'false';

export const SAMPLING_FIELD_DEFS: readonly SamplingFieldDef[] = [
  {
    key: 'temperature',
    labelId: 'apps.sceneInstance.sampling.temperature',
    hintId: 'apps.sceneInstance.sampling.temperatureHint',
    kind: 'number',
    min: 0,
    max: 2,
    step: 0.1,
  },
  {
    key: 'max_tokens',
    labelId: 'apps.sceneInstance.sampling.maxTokens',
    hintId: 'apps.sceneInstance.sampling.maxTokensHint',
    kind: 'integer',
    min: 1,
  },
  {
    key: 'top_p',
    labelId: 'apps.sceneInstance.sampling.topP',
    hintId: 'apps.sceneInstance.sampling.topPHint',
    kind: 'number',
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    key: 'presence_penalty',
    labelId: 'apps.sceneInstance.sampling.presencePenalty',
    hintId: 'apps.sceneInstance.sampling.presencePenaltyHint',
    kind: 'number',
    min: -2,
    max: 2,
    step: 0.1,
  },
  {
    key: 'frequency_penalty',
    labelId: 'apps.sceneInstance.sampling.frequencyPenalty',
    hintId: 'apps.sceneInstance.sampling.frequencyPenaltyHint',
    kind: 'number',
    min: -2,
    max: 2,
    step: 0.1,
  },
  {
    key: 'max_completion_tokens',
    labelId: 'apps.sceneInstance.sampling.maxCompletionTokens',
    hintId: 'apps.sceneInstance.sampling.maxCompletionTokensHint',
    kind: 'integer',
    min: 1,
  },
  {
    key: 'thinking',
    labelId: 'apps.sceneInstance.sampling.thinking',
    hintId: 'apps.sceneInstance.sampling.thinkingHint',
    kind: 'thinking',
  },
  {
    key: 'reasoning_effort',
    labelId: 'apps.sceneInstance.sampling.reasoningEffort',
    kind: 'text',
  },
  {
    key: 'parallel_tool_calls',
    labelId: 'apps.sceneInstance.sampling.parallelToolCalls',
    hintId: 'apps.sceneInstance.sampling.parallelToolCallsHint',
    kind: 'boolean',
  },
  {
    key: 'seed',
    labelId: 'apps.sceneInstance.sampling.seed',
    kind: 'integer',
  },
  {
    key: 'include_usage',
    labelId: 'apps.sceneInstance.sampling.includeUsage',
    hintId: 'apps.sceneInstance.sampling.includeUsageHint',
    kind: 'boolean',
  },
  {
    key: 'n',
    labelId: 'apps.sceneInstance.sampling.n',
    kind: 'integer',
    min: 1,
  },
  {
    key: 'logprobs',
    labelId: 'apps.sceneInstance.sampling.logprobs',
    kind: 'boolean',
  },
  {
    key: 'top_logprobs',
    labelId: 'apps.sceneInstance.sampling.topLogprobs',
    kind: 'integer',
    min: 0,
  },
];

export type SamplingIssueCode =
  'number' | 'integer' | 'text' | 'boolean' | 'thinking' | 'min' | 'max';

export interface SamplingFieldIssue {
  code: SamplingIssueCode;
  min?: number;
  max?: number;
}

export type InstanceConfigParse =
  | { status: 'empty'; value: Record<string, unknown>; text: string }
  | { status: 'object'; value: Record<string, unknown>; text: string }
  | { status: 'legacy'; value: Record<string, unknown>; text: string }
  | { status: 'invalid'; value: Record<string, unknown>; text: string };

export function parseInstanceConfig(raw?: string | null): InstanceConfigParse {
  const text = raw ?? '';
  if (!text.trim()) {
    return { status: 'empty', value: {}, text };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 'invalid', value: {}, text };
  }
  if (!isPlainRecord(parsed)) {
    return { status: 'legacy', value: {}, text };
  }
  return { status: 'object', value: parsed, text };
}

export function instanceConfigFromObject(
  value: Record<string, unknown>,
): string {
  return JSON.stringify(value, null, JSON_INDENT);
}

export function readSamplingNumber(
  value: Record<string, unknown>,
  key: string,
): number | null {
  const raw = value[key];
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return null;
}

export function readSamplingText(
  value: Record<string, unknown>,
  key: string,
): string {
  const raw = value[key];
  return typeof raw === 'string' ? raw : '';
}

export function normalizeThinkingSelectValue(
  value: Record<string, unknown>,
): string {
  const raw = value.thinking;
  if (raw === true) return SAMPLING_THINKING_VALUE.ENABLED;
  if (raw === false) return SAMPLING_THINKING_VALUE.DISABLED;
  if (typeof raw !== 'string') return SAMPLING_SELECT_INHERIT;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'enabled' || normalized === 'true') {
    return SAMPLING_THINKING_VALUE.ENABLED;
  }
  if (normalized === 'disabled' || normalized === 'false') {
    return SAMPLING_THINKING_VALUE.DISABLED;
  }
  return SAMPLING_SELECT_INHERIT;
}

export function normalizeBooleanSelectValue(
  value: Record<string, unknown>,
  key: string,
): string {
  const raw = value[key];
  if (raw === true) return SAMPLING_SELECT_TRUE;
  if (raw === false) return SAMPLING_SELECT_FALSE;
  return SAMPLING_SELECT_INHERIT;
}

export function updateSamplingFieldValue(
  value: Record<string, unknown>,
  key: string,
  next: unknown,
): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...value };
  if (
    next === undefined ||
    next === null ||
    (typeof next === 'string' && next.trim() === '')
  ) {
    delete copy[key];
    return copy;
  }
  copy[key] = next;
  return copy;
}

export function validateSamplingConfig(
  value: Record<string, unknown>,
): Record<string, SamplingFieldIssue> {
  const issues: Record<string, SamplingFieldIssue> = {};
  for (const def of SAMPLING_FIELD_DEFS) {
    const raw = value[def.key];
    if (raw === undefined || raw === null) continue;
    if (def.kind === 'number' || def.kind === 'integer') {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        issues[def.key] = {
          code: def.kind === 'integer' ? 'integer' : 'number',
        };
        continue;
      }
      if (def.kind === 'integer' && !Number.isInteger(raw)) {
        issues[def.key] = { code: 'integer' };
        continue;
      }
      if (def.min !== undefined && raw < def.min) {
        issues[def.key] = { code: 'min', min: def.min };
        continue;
      }
      if (def.max !== undefined && raw > def.max) {
        issues[def.key] = { code: 'max', max: def.max };
        continue;
      }
      continue;
    }
    if (def.kind === 'thinking') {
      if (typeof raw === 'boolean') continue;
      if (typeof raw === 'string') continue;
      issues[def.key] = { code: 'thinking' };
      continue;
    }
    if (def.kind === 'boolean') {
      if (typeof raw !== 'boolean') {
        issues[def.key] = { code: 'boolean' };
      }
      continue;
    }
    if (def.kind === 'text') {
      if (typeof raw !== 'string') {
        issues[def.key] = { code: 'text' };
      }
    }
  }
  return issues;
}

export function samplingIssueMessage(issue: SamplingFieldIssue): {
  id: string;
  values?: Record<string, string | number>;
} {
  if (issue.code === 'min') {
    return {
      id: 'apps.sceneInstance.fieldMin',
      values: { min: issue.min ?? '' },
    };
  }
  if (issue.code === 'max') {
    return {
      id: 'apps.sceneInstance.fieldMax',
      values: { max: issue.max ?? '' },
    };
  }
  if (issue.code === 'integer') {
    return { id: 'apps.sceneInstance.fieldInteger' };
  }
  if (issue.code === 'number') {
    return { id: 'apps.sceneInstance.fieldNumber' };
  }
  if (issue.code === 'text') {
    return { id: 'apps.sceneInstance.fieldText' };
  }
  if (issue.code === 'boolean') {
    return { id: 'apps.sceneInstance.fieldBoolean' };
  }
  return { id: 'apps.sceneInstance.fieldThinking' };
}

export function readSamplingIssueMessageId(issue: SamplingFieldIssue): string {
  const message = samplingIssueMessage(issue);
  return message.id;
}

export function countCapabilitySpecs(parse: CapabilitySpecsParse): number {
  return parse.status === 'array' ? parse.items.length : 0;
}

export function countSamplingParams(parse: InstanceConfigParse): number {
  return parse.status === 'object' ? Object.keys(parse.value).length : 0;
}

export function readSamplingFieldDef(
  key: string,
): SamplingFieldDef | undefined {
  return SAMPLING_FIELD_DEFS.find((def) => def.key === key);
}

export interface SceneInstanceFormValues {
  systemPrompt: string;
  capabilitySpecs: string;
  instanceConfig: string;
  templateInstanceId: number | null;
}

export interface SceneInstanceFormErrors {
  promptTooLong: boolean;
  capabilityTooLong: boolean;
  configTooLong: boolean;
  capabilityInvalid: boolean;
  capabilityItemsInvalid: boolean;
  configInvalid: boolean;
  configFieldsInvalid: boolean;
}

export interface SceneInstanceFormAnalysis {
  capabilitySpecs: CapabilitySpecsParse;
  instanceConfig: InstanceConfigParse;
  samplingIssues: Record<string, SamplingFieldIssue>;
  errors: SceneInstanceFormErrors;
  valid: boolean;
}

export function analyzeSceneInstanceForm(
  values: SceneInstanceFormValues,
): SceneInstanceFormAnalysis {
  const capabilitySpecs = parseCapabilitySpecs(values.capabilitySpecs);
  const instanceConfig = parseInstanceConfig(values.instanceConfig);
  const samplingIssues =
    instanceConfig.status === 'object'
      ? validateSamplingConfig(instanceConfig.value)
      : {};
  const capabilityItemsInvalid =
    capabilitySpecs.status === 'array' &&
    capabilitySpecs.items.some((item) => !isCapabilitySpecItemValid(item));
  const errors: SceneInstanceFormErrors = {
    promptTooLong:
      values.systemPrompt.length > SCENE_INSTANCE_LIMITS.systemPrompt,
    capabilityTooLong:
      values.capabilitySpecs.length > SCENE_INSTANCE_LIMITS.capabilitySpecs,
    configTooLong:
      values.instanceConfig.length > SCENE_INSTANCE_LIMITS.instanceConfig,
    capabilityInvalid: capabilitySpecs.status === 'invalid',
    capabilityItemsInvalid,
    configInvalid: instanceConfig.status === 'invalid',
    configFieldsInvalid: Object.keys(samplingIssues).length > 0,
  };
  const valid = !Object.values(errors).some(Boolean);
  return {
    capabilitySpecs,
    instanceConfig,
    samplingIssues,
    errors,
    valid,
  };
}

export function buildSceneInstanceTemplatePayload(
  values: SceneInstanceFormValues,
): {
  systemPrompt?: string;
  capabilitySpecs?: string;
  instanceConfig?: string;
  templateInstanceId: number | null;
} {
  return {
    systemPrompt: values.systemPrompt.trim() || undefined,
    capabilitySpecs: values.capabilitySpecs.trim() || undefined,
    instanceConfig: values.instanceConfig.trim() || undefined,
    templateInstanceId: values.templateInstanceId ?? null,
  };
}

export function isSceneInstanceDirty(
  values: SceneInstanceFormValues,
  initial: SceneInstanceFormValues,
): boolean {
  return (
    values.systemPrompt !== initial.systemPrompt ||
    values.capabilitySpecs !== initial.capabilitySpecs ||
    values.instanceConfig !== initial.instanceConfig ||
    (values.templateInstanceId ?? null) !== (initial.templateInstanceId ?? null)
  );
}
