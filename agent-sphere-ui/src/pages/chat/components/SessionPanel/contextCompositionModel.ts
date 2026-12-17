export interface ContextCategoryInput {
  key?: string | null;
  tokens?: number | null;
}

export interface ContextHistoryInput {
  interactionId?: number | null;
  runId?: number | null;
  turnNo?: number | null;
  promptTokens?: number | null;
  createdAt?: string | null;
}

export interface ContextCompositionData {
  available?: boolean;
  interactionId?: number | null;
  runId?: number | null;
  turnNo?: number | null;
  modelName?: string | null;
  recordedAt?: string | null;
  totalTokens?: number | null;
  categories?: ContextCategoryInput[] | null;
  history?: ContextHistoryInput[] | null;
}

export type ContextCategoryKey =
  | 'system'
  | 'tools'
  | 'contextRules'
  | 'messages'
  | 'toolResults'
  | 'summary'
  | 'thinking'
  | 'images';

export interface ContextCategory {
  key: ContextCategoryKey;
  tokens: number;
}

export interface ContextSegment {
  key: ContextCategoryKey;
  tokens: number;
  /** Share of the context window (0-100), used to draw the segmented bar. */
  widthPercent: number;
  /** Share of the tokens currently in use (0-100). */
  usedPercent: number;
  color: string;
}

export interface ContextTrendPoint {
  interactionId?: number | null;
  runId?: number | null;
  turnNo?: number | null;
  promptTokens: number;
  createdAt?: string | null;
  deltaTokens: number | null;
  heightPercent: number;
}

export const CONTEXT_CATEGORY_COLORS: Record<ContextCategoryKey, string> = {
  system: '#5b8ff9',
  tools: '#61d9a6',
  contextRules: '#9270ca',
  messages: '#5ad8a6',
  toolResults: '#f6bd16',
  summary: '#e8684a',
  thinking: '#6dc8ec',
  images: '#ff9d4d',
};

const USED_GROUP: ContextCategoryKey[] = [
  'messages',
  'toolResults',
  'summary',
  'thinking',
  'images',
];

const SETUP_GROUP: ContextCategoryKey[] = ['system', 'tools', 'contextRules'];

const KNOWN_KEYS = new Set<string>([...USED_GROUP, ...SETUP_GROUP]);

function isKnownKey(key: string): key is ContextCategoryKey {
  return KNOWN_KEYS.has(key);
}

function percent(part: number, total: number): number {
  if (!(total > 0) || !(part > 0)) return 0;
  return Math.round((part * 1000) / total) / 10;
}

/** Merges duplicate keys, drops unknown/zero entries and sorts descending by tokens. */
export function normalizeContextCategories(
  categories?: ContextCategoryInput[] | null,
): ContextCategory[] {
  const totals = new Map<ContextCategoryKey, number>();
  for (const category of categories ?? []) {
    const key = category?.key;
    const tokens = Number(category?.tokens ?? 0);
    if (!key || !isKnownKey(key) || !(tokens > 0)) continue;
    totals.set(key, (totals.get(key) ?? 0) + tokens);
  }
  return [...totals.entries()]
    .map(([key, tokens]) => ({ key, tokens }))
    .sort((a, b) => b.tokens - a.tokens || a.key.localeCompare(b.key));
}

export function contextCategoriesInGroup(
  categories: ContextCategory[],
  group: 'used' | 'setup',
): ContextCategory[] {
  const keys = group === 'used' ? USED_GROUP : SETUP_GROUP;
  return categories.filter((category) => keys.includes(category.key));
}

export function contextUsedTotal(categories: ContextCategory[]): number {
  return contextCategoriesInGroup(categories, 'used').reduce(
    (sum, category) => sum + category.tokens,
    0,
  );
}

/**
 * Builds the segmented progress bar. The denominator is the context window when known;
 * when the current context exceeds the configured window the bar still fills to 100%.
 */
export function buildContextSegments(
  categories: ContextCategory[],
  maxInputTokens?: number | null,
  totalTokens?: number | null,
): ContextSegment[] {
  const total =
    totalTokens && totalTokens > 0
      ? totalTokens
      : categories.reduce((sum, category) => sum + category.tokens, 0);
  const window = Math.max(
    maxInputTokens && maxInputTokens > 0 ? maxInputTokens : 0,
    total,
  );
  if (total <= 0 || window <= 0) return [];
  return categories.map((category) => ({
    key: category.key,
    tokens: category.tokens,
    widthPercent: Math.min(100, percent(category.tokens, window)),
    usedPercent: percent(category.tokens, total),
    color: CONTEXT_CATEGORY_COLORS[category.key],
  }));
}

/** Builds the "Added over time" bars (chronological; first bar has no delta). */
export function buildContextTrend(
  history?: ContextHistoryInput[] | null,
): ContextTrendPoint[] {
  const valid = (history ?? []).filter(
    (point): point is ContextHistoryInput & { promptTokens: number } =>
      point != null &&
      typeof point.promptTokens === 'number' &&
      point.promptTokens > 0,
  );
  if (valid.length === 0) return [];
  const maxTokens = Math.max(...valid.map((point) => point.promptTokens));
  let previous: number | null = null;
  return valid.map((point) => {
    const deltaTokens = previous == null ? null : point.promptTokens - previous;
    previous = point.promptTokens;
    return {
      interactionId: point.interactionId,
      runId: point.runId,
      turnNo: point.turnNo,
      promptTokens: point.promptTokens,
      createdAt: point.createdAt,
      deltaTokens,
      heightPercent: Math.max(4, percent(point.promptTokens, maxTokens)),
    };
  });
}

export function formatTrendTime(createdAt?: string | null): string {
  if (!createdAt) return '-';
  const trimmed = createdAt.trim();
  const match = trimmed.match(/^\d{4}-(\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  return match ? `${match[1]} ${match[2]}` : trimmed;
}
