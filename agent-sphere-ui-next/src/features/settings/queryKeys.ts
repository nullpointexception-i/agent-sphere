import { tenantQueryKey } from '@/utils/queryKeys';

export const settingsQueryKeys = {
  providers: (
    tenantId: number | null | undefined,
    scope: string,
    page: number,
    keyword: string,
  ) => tenantQueryKey(tenantId, 'settings-providers', scope, page, keyword),
  providersPrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'settings-providers'),
  providerOptions: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'settings-provider-options'),
  routes: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'settings-routes'),
  apiKeys: (tenantId: number | null | undefined, providerId?: number) =>
    tenantQueryKey(tenantId, 'settings-api-keys', providerId),
  routeOptions: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'model-routes'),
  modelCompanies: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'model-companies'),
  modelProviders: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'model-providers'),
  capabilities: (
    tenantId: number | null | undefined,
    category: string,
    page: number,
    keyword: string,
  ) =>
    tenantQueryKey(tenantId, 'settings-capabilities', category, page, keyword),
  capabilitiesPrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'settings-capabilities'),
  builtin: (tenantId: number | null | undefined, page: number) =>
    tenantQueryKey(tenantId, 'settings-builtin', page),
  mcpTools: (tenantId: number | null | undefined, targetId?: number) =>
    tenantQueryKey(tenantId, 'settings-mcp-tools', targetId),
  hub: (
    tenantId: number | null | undefined,
    kind: string,
    page: number,
    keyword: string,
    scopeFilter: string,
  ) => tenantQueryKey(tenantId, 'hub', kind, page, keyword, scopeFilter),
  hubPrefix: (tenantId: number | null | undefined, kind?: string) =>
    kind
      ? tenantQueryKey(tenantId, 'hub', kind)
      : tenantQueryKey(tenantId, 'hub'),
  devicesSummary: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'settings-devices-summary'),
  deviceCatalog: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'settings-device-catalog'),
  sharedProviders: (
    tenantId: number | null | undefined,
    scope: string,
    page: number,
    keyword: string,
  ) => tenantQueryKey(tenantId, 'shared-providers', scope, page, keyword),
  sharedProvidersPrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'shared-providers'),
  sharedProviderOptions: (
    tenantId: number | null | undefined,
    scope: string,
  ) => tenantQueryKey(tenantId, 'shared-provider-options', scope),
  sharedRoutes: (
    tenantId: number | null | undefined,
    scope: string,
    keyword: string,
  ) => tenantQueryKey(tenantId, 'shared-routes', scope, keyword),
  sharedRoutesPrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'shared-routes'),
  sharedApiKeys: (
    tenantId: number | null | undefined,
    providerId?: number,
  ) => tenantQueryKey(tenantId, 'shared-api-keys', providerId),
  sharedInstances: (
    tenantId: number | null | undefined,
    scope: string,
    page: number,
    keyword: string,
    instanceRole: string,
  ) =>
    tenantQueryKey(
      tenantId,
      'shared-instances',
      scope,
      page,
      keyword,
      instanceRole,
    ),
  sharedInstancesPrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'shared-instances'),
  sharedHub: (
    tenantId: number | null | undefined,
    kind: string,
    page: number,
    keyword: string,
    scopeFilter: string,
  ) =>
    tenantQueryKey(tenantId, 'shared-hub', kind, page, keyword, scopeFilter),
  sharedHubPrefix: (tenantId: number | null | undefined, kind?: string) =>
    kind
      ? tenantQueryKey(tenantId, 'shared-hub', kind)
      : tenantQueryKey(tenantId, 'shared-hub'),
} as const;
