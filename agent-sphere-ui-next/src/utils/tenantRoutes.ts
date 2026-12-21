import { ROUTES } from '@/constants/routes';

const TENANT_DETAIL_ROUTE_RULES: ReadonlyArray<{
  pattern: RegExp;
  fallback: string;
}> = [
  { pattern: /^\/chat\/[^/]+/, fallback: ROUTES.CHAT },
  { pattern: /^\/collab\/avatars\/[^/]+\/training/, fallback: ROUTES.COLLAB },
  { pattern: /^\/collab\/[^/]+/, fallback: ROUTES.COLLAB },
  { pattern: /^\/apps\/[^/]+/, fallback: ROUTES.APPS },
];

export function tenantSafeFallbackRoute(pathname: string): string | null {
  const rule = TENANT_DETAIL_ROUTE_RULES.find((item) =>
    item.pattern.test(pathname),
  );
  return rule?.fallback ?? null;
}
