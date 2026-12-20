function compactUnit(value: number): string {
  return value >= 100
    ? String(Math.round(value))
    : String(Math.round(value * 10) / 10);
}

export function formatTokens(value?: number | null): string {
  if (value === null || value === undefined) return '-';
  if (value >= 1_000_000) return `${compactUnit(value / 1_000_000)}m`;
  if (value >= 1_000) return `${compactUnit(value / 1_000)}k`;
  return String(value);
}

export function formatSignedTokens(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '-';
  }
  const sign = value >= 0 ? '+' : '-';
  return `${sign}${formatTokens(Math.abs(value))}`;
}

export function cacheHitRate(
  usage?: {
    cacheHitRate?: number | null;
    cacheHitTokens?: number | null;
    cacheMissTokens?: number | null;
  } | null,
): number | null {
  if (!usage) return null;
  if (typeof usage.cacheHitRate === 'number') return usage.cacheHitRate;
  const hit = Number(usage.cacheHitTokens || 0);
  const miss = Number(usage.cacheMissTokens || 0);
  const denominator = hit + miss;
  if (!(denominator > 0)) return null;
  return Math.round((hit * 1000) / denominator) / 10;
}

export function formatDateTime(value?: string | number | Date | null): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'string') {
    const normalized = value.trim().replace('T', ' ');
    if (!normalized) return '-';
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(normalized)) {
      return normalized.slice(0, 19);
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

export function contextPercent(
  latestPromptTokens?: number | null,
  maxInputTokens?: number | null,
): number | null {
  if (
    latestPromptTokens == null ||
    maxInputTokens == null ||
    maxInputTokens <= 0
  )
    return null;
  return Math.round((latestPromptTokens * 1000) / maxInputTokens) / 10;
}
