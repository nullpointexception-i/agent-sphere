import type { QueryClient } from '@tanstack/react-query';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { COMPLETION_PROTOCOL, REASONING_SETTING } from '@/constants/status';
import { MODEL_TOKEN_UNIT } from '@/constants/ui';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import {
  MODELS_SCOPE,
  REASONING_MODE,
  ROUTE_FORM_DEFAULTS,
} from './models.constants';

export interface ModelProviderRecord {
  id: number;
  name: string;
  baseUrl?: string;
  config?: string;
  status?: string;
  ownerScope?: string;
  apiKeyId?: number | null;
  createdBy?: string;
  tenantId?: number;
}

export interface ModelRouteRecord {
  id: number;
  providerId: number;
  providerName?: string;
  modelName: string;
  company?: string | null;
  weight?: number;
  fallbackIds?: string | number[] | null;
  maxInputTokens?: number | null;
  maxOutputTokens?: number | null;
  status?: string;
  supportsAttachment?: boolean;
  completionProtocol?: string;
  reasoningSupported?: boolean | null;
  reasoningLevels?: string | null;
  reasoningAnswerReserveRatio?: number | null;
  isDefault?: boolean;
  ownerScope?: string;
  tenantId?: number;
}

export interface ModelCompanyRecord {
  value: string;
  nameEn: string;
  nameCn: string;
}

export interface ModelApiKeyRecord {
  id: number;
  providerId?: number;
  alias?: string;
  status?: string;
  ownerScope?: string;
  createdBy?: string;
}

export interface ProviderFormValues {
  name: string;
  baseUrl: string;
  config?: string;
}

export interface RouteFormValues {
  providerId: number;
  modelName: string;
  company?: string;
  weight?: number;
  fallbackIds?: number[];
  maxInputTokens: number;
  maxOutputTokens: number;
  supportsAttachment?: boolean;
  completionProtocol?: string;
  reasoningSetting?: string;
  reasoningLevels?: string[];
  reasoningAnswerReserveRatio?: number;
  isDefault?: boolean;
}

export interface ModelOption {
  value: number;
  label: string;
  providerName?: string;
}

export interface ModelCompanyOption {
  value: string;
  label: string;
}

export interface ModelPermissions {
  canCreateProvider: boolean;
  canUpdateProvider: boolean;
  canDeleteProvider: boolean;
  canCreateRoute: boolean;
  canUpdateRoute: boolean;
  canDeleteRoute: boolean;
  canCreateApiKey: boolean;
  canDeleteApiKey: boolean;
  canSetActiveApiKey: boolean;
  canManageApiKeys: boolean;
}

export function isPersonalModelScope(scope: string): boolean {
  return scope === MODELS_SCOPE.PERSONAL;
}

export function resolveModelPermissions(
  permissions: string[] | undefined,
  scope: string,
  readOnly = false,
): ModelPermissions {
  const personalScope = isPersonalModelScope(scope);
  const canWriteScope =
    !readOnly &&
    (personalScope ||
      hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_TENANT));
  const canCreateApiKey =
    canWriteScope &&
    hasPermission(permissions, PERMISSIONS.MODEL_API_KEY_CREATE);
  const canDeleteApiKey =
    canWriteScope &&
    hasPermission(permissions, PERMISSIONS.MODEL_API_KEY_DELETE);
  const canSetActiveApiKey =
    canWriteScope &&
    hasPermission(permissions, PERMISSIONS.MODEL_API_KEY_SET_ACTIVE);
  return {
    canCreateProvider:
      canWriteScope &&
      hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_CREATE),
    canUpdateProvider:
      canWriteScope &&
      hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_UPDATE),
    canDeleteProvider:
      canWriteScope &&
      hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_DELETE),
    canCreateRoute:
      canWriteScope &&
      hasPermission(permissions, PERMISSIONS.MODEL_ROUTE_CREATE),
    canUpdateRoute:
      canWriteScope &&
      hasPermission(permissions, PERMISSIONS.MODEL_ROUTE_UPDATE),
    canDeleteRoute:
      canWriteScope &&
      hasPermission(permissions, PERMISSIONS.MODEL_ROUTE_DELETE),
    canCreateApiKey,
    canDeleteApiKey,
    canSetActiveApiKey,
    canManageApiKeys: Boolean(
      canCreateApiKey ||
        canDeleteApiKey ||
        canSetActiveApiKey ||
        (canWriteScope &&
          hasPermission(permissions, PERMISSIONS.MODEL_API_KEY_UPDATE)),
    ),
  };
}

export function providerPageQueryKey(
  tenantId: number | null | undefined,
  scope: string,
  page: number,
  keyword: string,
) {
  return isPersonalModelScope(scope)
    ? settingsQueryKeys.providers(tenantId, scope, page, keyword)
    : settingsQueryKeys.sharedProviders(tenantId, scope, page, keyword);
}

export function providerOptionsQueryKey(
  tenantId: number | null | undefined,
  scope: string,
) {
  return isPersonalModelScope(scope)
    ? settingsQueryKeys.providerOptions(tenantId)
    : settingsQueryKeys.sharedProviderOptions(tenantId, scope);
}

export function routesQueryKey(
  tenantId: number | null | undefined,
  scope: string,
  keyword = '',
) {
  return isPersonalModelScope(scope)
    ? settingsQueryKeys.routes(tenantId)
    : settingsQueryKeys.sharedRoutes(tenantId, scope, keyword);
}

export function apiKeysQueryKey(
  tenantId: number | null | undefined,
  scope: string,
  providerId?: number,
) {
  return isPersonalModelScope(scope)
    ? settingsQueryKeys.apiKeys(tenantId, providerId)
    : settingsQueryKeys.sharedApiKeys(tenantId, providerId);
}

export function invalidateModelsQueries(
  queryClient: QueryClient,
  tenantId: number | null | undefined,
  scope: string,
): void {
  if (isPersonalModelScope(scope)) {
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.providersPrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.providerOptions(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.routes(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.apiKeys(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.routeOptions(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.modelProviders(tenantId),
    });
    return;
  }
  void queryClient.invalidateQueries({
    queryKey: settingsQueryKeys.sharedProvidersPrefix(tenantId),
  });
  void queryClient.invalidateQueries({
    queryKey: settingsQueryKeys.sharedProviderOptions(tenantId, scope),
  });
  void queryClient.invalidateQueries({
    queryKey: settingsQueryKeys.sharedRoutesPrefix(tenantId),
  });
  void queryClient.invalidateQueries({
    queryKey: settingsQueryKeys.sharedApiKeys(tenantId),
  });
}

export function parseReasoningLevels(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function parseFallbackIds(raw?: string | number[] | null): number[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(Number).filter((item) => Number.isFinite(item) && item > 0);
  }
  return String(raw)
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0);
}

export function toTokenK(tokens?: number | null): number | undefined {
  return Math.round((tokens || 0) / MODEL_TOKEN_UNIT) || undefined;
}

export function buildProviderPayload(
  values: ProviderFormValues,
  scope?: string,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: values.name?.trim(),
    baseUrl: values.baseUrl?.trim(),
    config: values.config,
  };
  if (scope) {
    payload.ownerScope = scope;
  }
  return payload;
}

export function resolveReasoningSetting(supported?: boolean | null): string {
  if (supported === true) return REASONING_SETTING.ENABLED;
  if (supported === false) return REASONING_SETTING.DISABLED;
  return REASONING_SETTING.INHERIT;
}

export function buildRouteFormInitialValues(
  route?: ModelRouteRecord | null,
): Partial<RouteFormValues> {
  if (!route) {
    return {
      weight: ROUTE_FORM_DEFAULTS.WEIGHT,
      completionProtocol: COMPLETION_PROTOCOL.STRICT_FINISH,
      reasoningSetting: REASONING_SETTING.INHERIT,
      reasoningLevels: [],
      reasoningAnswerReserveRatio: ROUTE_FORM_DEFAULTS.REASONING_RESERVE_RATIO,
      supportsAttachment: ROUTE_FORM_DEFAULTS.SUPPORTS_ATTACHMENT,
      isDefault: ROUTE_FORM_DEFAULTS.IS_DEFAULT,
    };
  }
  return {
    providerId: route.providerId,
    modelName: route.modelName,
    company: route.company || undefined,
    weight: route.weight ?? ROUTE_FORM_DEFAULTS.WEIGHT,
    fallbackIds: parseFallbackIds(route.fallbackIds),
    maxInputTokens: toTokenK(route.maxInputTokens),
    maxOutputTokens: toTokenK(route.maxOutputTokens),
    supportsAttachment: Boolean(route.supportsAttachment),
    completionProtocol:
      route.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
    reasoningSetting: resolveReasoningSetting(route.reasoningSupported),
    reasoningLevels: parseReasoningLevels(route.reasoningLevels),
    reasoningAnswerReserveRatio:
      route.reasoningAnswerReserveRatio ??
      ROUTE_FORM_DEFAULTS.REASONING_RESERVE_RATIO,
    isDefault: Boolean(route.isDefault),
  };
}

export function buildRoutePayload(
  values: RouteFormValues,
): Record<string, unknown> {
  const reasoningSupported =
    values.reasoningSetting === REASONING_SETTING.ENABLED
      ? true
      : values.reasoningSetting === REASONING_SETTING.DISABLED
        ? false
        : null;
  return {
    providerId: values.providerId,
    modelName: values.modelName?.trim(),
    company: values.company,
    weight: values.weight ?? ROUTE_FORM_DEFAULTS.WEIGHT,
    fallbackIds: values.fallbackIds?.length
      ? values.fallbackIds.join(',')
      : undefined,
    maxInputTokens: Math.round((values.maxInputTokens || 0) * MODEL_TOKEN_UNIT),
    maxOutputTokens: Math.round(
      (values.maxOutputTokens || 0) * MODEL_TOKEN_UNIT,
    ),
    supportsAttachment: Boolean(values.supportsAttachment),
    completionProtocol:
      values.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
    reasoningSupported,
    reasoningMode:
      reasoningSupported === true ? REASONING_MODE.LEVELS : undefined,
    reasoningLevels:
      reasoningSupported === true && values.reasoningLevels?.length
        ? JSON.stringify(values.reasoningLevels)
        : undefined,
    reasoningAnswerReserveRatio:
      reasoningSupported === true
        ? values.reasoningAnswerReserveRatio
        : undefined,
    isDefault: Boolean(values.isDefault),
  };
}

export function buildProviderOptions(
  providers: ModelProviderRecord[] = [],
): ModelOption[] {
  return providers.map((item) => ({ value: item.id, label: item.name }));
}

export function buildCompanyOptions(
  companies: ModelCompanyRecord[] = [],
  english = false,
): ModelCompanyOption[] {
  return companies.map(({ value, nameEn, nameCn }) => {
    const [name, alias] = english ? [nameEn, nameCn] : [nameCn, nameEn];
    return { value, label: name === alias ? name : `${name} (${alias})` };
  });
}

export function buildRouteOptions(
  routes: ModelRouteRecord[] = [],
): ModelOption[] {
  return routes.map((item) => ({
    value: item.id,
    label: item.modelName,
    ...(item.providerName ? { providerName: item.providerName } : {}),
  }));
}

export function filterFallbackOptions(
  options: ModelOption[],
  editingRouteId?: number,
): ModelOption[] {
  if (editingRouteId === undefined) return options;
  return options.filter((item) => item.value !== editingRouteId);
}
