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
  widthPercent: number;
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

export const CONTEXT_TREND_LIMIT = 8;

function isKnownKey(key: string): key is ContextCategoryKey {
  return KNOWN_KEYS.has(key);
}

function share(part: number, total: number): number {
  if (!(total > 0) || !(part > 0)) return 0;
  return Math.round((part * 1000) / total) / 10;
}

function positiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0)
    return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export function normalizeContextCategories(
  categories?: any[] | null,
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

export function contextCategoryPercent(
  category: ContextCategory,
  total: number,
): number {
  return share(category.tokens, total);
}

export function buildContextSegments(
  categories: ContextCategory[],
  maxInputTokens?: number | null,
  totalTokens?: number | null,
): ContextSegment[] {
  const total =
    totalTokens && totalTokens > 0
      ? totalTokens
      : categories.reduce((sum, category) => sum + category.tokens, 0);
  const windowSize = Math.max(
    maxInputTokens && maxInputTokens > 0 ? maxInputTokens : 0,
    total,
  );
  if (total <= 0 || windowSize <= 0) return [];
  return categories.map((category) => ({
    key: category.key,
    tokens: category.tokens,
    widthPercent: Math.min(100, share(category.tokens, windowSize)),
    usedPercent: share(category.tokens, total),
    color: CONTEXT_CATEGORY_COLORS[category.key],
  }));
}

export function buildContextTrend(history?: any[] | null): ContextTrendPoint[] {
  const valid: Array<{
    promptTokens: number;
    interactionId?: number | null;
    runId?: number | null;
    turnNo?: number | null;
    createdAt?: string | null;
  }> = [];
  for (const point of history ?? []) {
    if (!point || typeof point !== 'object') continue;
    const promptTokens = positiveNumber(point.promptTokens);
    if (promptTokens == null) continue;
    valid.push({
      promptTokens,
      interactionId: point.interactionId,
      runId: point.runId,
      turnNo: point.turnNo,
      createdAt: point.createdAt,
    });
  }
  if (!valid.length) return [];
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
      heightPercent: Math.max(4, share(point.promptTokens, maxTokens)),
    };
  });
}

export function formatTrendTime(createdAt?: string | null): string {
  if (!createdAt) return '-';
  const trimmed = createdAt.trim();
  const match = trimmed.match(/^\d{4}-(\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  return match ? `${match[1]} ${match[2]}` : trimmed;
}

export function formatContextRecordedAt(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  const match = trimmed.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/,
  );
  return match ? `${match[1]} ${match[2]}` : trimmed;
}
