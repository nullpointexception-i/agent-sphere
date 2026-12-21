import { RESOURCE_SCOPE } from '@/constants/status';
import { tenantQueryKey } from '@/utils/queryKeys';

export const instanceQueryKeys = {
  all: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'instances-all'),
  page: (
    tenantId: number | null | undefined,
    page: number,
    scope: string,
    keyword: string,
  ) => tenantQueryKey(tenantId, 'instances-page', page, scope, keyword),
  pagePrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'instances-page'),
  sharedPage: (
    tenantId: number | null | undefined,
    scope: string,
    page: number,
    keyword: string,
  ) =>
    tenantQueryKey(tenantId, 'instance-shared-page', scope, page, keyword),
  sharedPagePrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'instance-shared-page'),
  modelRoutes: (
    tenantId: number | null | undefined,
    scope: string = RESOURCE_SCOPE.USER,
  ) => tenantQueryKey(tenantId, 'instances-model-routes', scope),
  capabilitiesFull: (
    tenantId: number | null | undefined,
    instanceId?: number,
  ) => tenantQueryKey(tenantId, 'instance-capabilities-full', instanceId),
  bindingOptions: (tenantId: number | null | undefined, bindingType?: string) =>
    tenantQueryKey(tenantId, 'instance-binding-options', bindingType),
  builtinCatalog: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'instance-builtin-catalog'),
  chatSessions: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'chat-sessions'),
  workerCapabilities: (
    tenantId: number | null | undefined,
    instanceId?: number,
  ) => tenantQueryKey(tenantId, 'worker-capabilities', instanceId),
  workerBuiltinCatalog: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'worker-builtin-catalog'),
  workerCapabilityOptions: (
    tenantId: number | null | undefined,
    bindingType: string,
    locale: string,
  ) => tenantQueryKey(tenantId, 'worker-capability-options', bindingType, locale),
} as const;
