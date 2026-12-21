import type {
  CompletionsPromptVO,
  CompletionsVO,
} from '@/services/agentSphere/completions';

export interface CompletionUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cacheHitTokens: number;
  cacheMissTokens: number;
}

export function parseCallUsage(raw?: string | null): CompletionUsage | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const prompt = Number(parsed.prompt_tokens) || 0;
    const completion = Number(parsed.completion_tokens) || 0;
    const total = Number(parsed.total_tokens) || prompt + completion;
    const details = (parsed.prompt_tokens_details || {}) as Record<
      string,
      unknown
    >;
    const cached =
      Number(details.cached_tokens) ||
      Number(parsed.prompt_cache_hit_tokens) ||
      0;
    return {
      promptTokens: prompt,
      completionTokens: completion,
      totalTokens: total,
      cacheHitTokens: cached,
      cacheMissTokens:
        Number(parsed.prompt_cache_miss_tokens) || Math.max(0, prompt - cached),
    };
  } catch {
    return null;
  }
}

export function isValidJsonText(value?: string | null): boolean {
  if (!value?.trim()) return true;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

export function prettyJson(value?: string | null): string {
  if (!value?.trim()) return '';
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export function resolveActivePromptVersion(
  record: CompletionsVO | null | undefined,
  prompts?: CompletionsPromptVO[] | null,
): number | null {
  if (!record) return null;
  if (record.activePromptVersion != null) return record.activePromptVersion;
  if (record.activePromptId == null) return null;
  const matched = (prompts || record.prompts || []).find(
    (prompt) => prompt.id === record.activePromptId,
  );
  return matched?.version ?? null;
}

export function promptVersionLabel(version?: number | null): string {
  return version == null ? '-' : `v${version}`;
}

export function formatRouteOption(route: any): string {
  const model = route?.modelName || `#${route?.id}`;
  return route?.providerName ? `${model} (${route.providerName})` : model;
}

export function routeLabelFor(
  routeId: number | null | undefined,
  routes: any[],
): string | null {
  if (!routeId) return null;
  const route = routes.find((item) => item.id === routeId);
  return route ? formatRouteOption(route) : `#${routeId}`;
}

export function resolveEnterpriseDisplayName(context: {
  pathNames?: string[];
  tenantName?: string;
}): string {
  const names = context.pathNames || [];
  const enterprisePathIndex = 1;
  if (names.length > enterprisePathIndex) return names[enterprisePathIndex];
  return context.tenantName || '-';
}
