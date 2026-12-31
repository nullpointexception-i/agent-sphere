import { PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import {
  COMPLETION_PROTOCOL,
  REASONING_SETTING,
  RESOURCE_SCOPE,
} from '@/constants/status';
import {
  buildCompanyOptions,
  buildRouteOptions,
  buildProviderOptions,
  buildProviderPayload,
  buildRouteFormInitialValues,
  buildRoutePayload,
  filterFallbackOptions,
  parseReasoningLevels,
  providerOptionsQueryKey,
  providerPageQueryKey,
  resolveModelPermissions,
  routesQueryKey,
  apiKeysQueryKey,
} from '../modelsModel';
import {
  buildSharedModelsAdminPath,
  MODELS_SCOPE,
  MODELS_VIEW,
  REASONING_MODE,
  ROUTE_FORM_DEFAULTS,
  SHARED_RESOURCES_ROUTE_QUERY,
} from '../models.constants';

const ALL_PERSONAL_PERMISSIONS = [
  PERMISSIONS.MODEL_PROVIDER_READ,
  PERMISSIONS.MODEL_PROVIDER_CREATE,
  PERMISSIONS.MODEL_PROVIDER_UPDATE,
  PERMISSIONS.MODEL_PROVIDER_DELETE,
  PERMISSIONS.MODEL_ROUTE_CREATE,
  PERMISSIONS.MODEL_ROUTE_UPDATE,
  PERMISSIONS.MODEL_ROUTE_DELETE,
  PERMISSIONS.MODEL_API_KEY_CREATE,
  PERMISSIONS.MODEL_API_KEY_UPDATE,
  PERMISSIONS.MODEL_API_KEY_DELETE,
  PERMISSIONS.MODEL_API_KEY_SET_ACTIVE,
];

describe('models settings model', () => {
  it('builds the shared resources management deep link', () => {
    expect(SHARED_RESOURCES_ROUTE_QUERY).toEqual({
      SECTION: 'sharedResources',
      TAB: 'models',
    });
    expect(buildSharedModelsAdminPath()).toBe(
      `${ROUTES.TENANT_ADMIN}?section=sharedResources&tab=models`,
    );
    expect(MODELS_SCOPE).toEqual({
      PERSONAL: RESOURCE_SCOPE.USER,
      SHARED: RESOURCE_SCOPE.ENTERPRISE,
    });
    expect(MODELS_VIEW).toEqual({ PERSONAL: 'personal', SHARED: 'shared' });
  });

  it('uses separate tenant-scoped query keys for personal and shared models', () => {
    expect(providerPageQueryKey(7, MODELS_SCOPE.PERSONAL, 2, 'gpt')).toEqual([
      'tenant',
      7,
      'settings-providers',
      RESOURCE_SCOPE.USER,
      2,
      'gpt',
    ]);
    expect(providerPageQueryKey(7, MODELS_SCOPE.SHARED, 2, 'gpt')).toEqual([
      'tenant',
      7,
      'shared-providers',
      RESOURCE_SCOPE.ENTERPRISE,
      2,
      'gpt',
    ]);
    expect(providerOptionsQueryKey(7, MODELS_SCOPE.PERSONAL)).toEqual([
      'tenant',
      7,
      'settings-provider-options',
    ]);
    expect(providerOptionsQueryKey(7, MODELS_SCOPE.SHARED)).toEqual([
      'tenant',
      7,
      'shared-provider-options',
      RESOURCE_SCOPE.ENTERPRISE,
    ]);
    expect(routesQueryKey(7, MODELS_SCOPE.PERSONAL)).toEqual([
      'tenant',
      7,
      'settings-routes',
    ]);
    expect(routesQueryKey(7, MODELS_SCOPE.SHARED)).toEqual([
      'tenant',
      7,
      'shared-routes',
      RESOURCE_SCOPE.ENTERPRISE,
      '',
    ]);
    expect(apiKeysQueryKey(7, MODELS_SCOPE.PERSONAL, 11)).toEqual([
      'tenant',
      7,
      'settings-api-keys',
      11,
    ]);
    expect(apiKeysQueryKey(7, MODELS_SCOPE.SHARED, 11)).toEqual([
      'tenant',
      7,
      'shared-api-keys',
      11,
    ]);
  });

  it('resolves writable model permissions by scope and read-only flag', () => {
    const personal = resolveModelPermissions(
      ALL_PERSONAL_PERMISSIONS,
      MODELS_SCOPE.PERSONAL,
    );
    expect(personal).toEqual({
      canCreateProvider: true,
      canUpdateProvider: true,
      canDeleteProvider: true,
      canCreateRoute: true,
      canUpdateRoute: true,
      canDeleteRoute: true,
      canCreateApiKey: true,
      canDeleteApiKey: true,
      canSetActiveApiKey: true,
      canManageApiKeys: true,
    });

    const personalReadOnly = resolveModelPermissions(
      ALL_PERSONAL_PERMISSIONS,
      MODELS_SCOPE.PERSONAL,
      true,
    );
    expect(personalReadOnly.canCreateProvider).toBe(false);
    expect(personalReadOnly.canUpdateRoute).toBe(false);
    expect(personalReadOnly.canManageApiKeys).toBe(false);

    const sharedWithoutTenantPermission = resolveModelPermissions(
      ALL_PERSONAL_PERMISSIONS,
      MODELS_SCOPE.SHARED,
    );
    expect(sharedWithoutTenantPermission.canCreateProvider).toBe(false);
    expect(sharedWithoutTenantPermission.canCreateRoute).toBe(false);
    expect(sharedWithoutTenantPermission.canManageApiKeys).toBe(false);

    const sharedWithTenantPermission = resolveModelPermissions(
      [...ALL_PERSONAL_PERMISSIONS, PERMISSIONS.MODEL_PROVIDER_TENANT],
      MODELS_SCOPE.SHARED,
    );
    expect(sharedWithTenantPermission.canCreateProvider).toBe(true);
    expect(sharedWithTenantPermission.canCreateRoute).toBe(true);
    expect(sharedWithTenantPermission.canCreateApiKey).toBe(true);

    const sharedReadOnly = resolveModelPermissions(
      [...ALL_PERSONAL_PERMISSIONS, PERMISSIONS.MODEL_PROVIDER_TENANT],
      MODELS_SCOPE.SHARED,
      true,
    );
    expect(sharedReadOnly.canCreateProvider).toBe(false);
    expect(sharedReadOnly.canDeleteProvider).toBe(false);
    expect(sharedReadOnly.canCreateRoute).toBe(false);
    expect(sharedReadOnly.canDeleteRoute).toBe(false);
    expect(sharedReadOnly.canDeleteApiKey).toBe(false);
    expect(sharedReadOnly.canManageApiKeys).toBe(false);

    const tenantPermissionOnly = resolveModelPermissions(
      [PERMISSIONS.MODEL_PROVIDER_TENANT],
      MODELS_SCOPE.PERSONAL,
    );
    expect(tenantPermissionOnly.canCreateProvider).toBe(false);
    expect(tenantPermissionOnly.canManageApiKeys).toBe(false);
  });

  it('builds provider payloads with fixed ownership scope only when requested', () => {
    expect(
      buildProviderPayload(
        {
          name: '  Personal Provider ',
          baseUrl: ' https://api.example.com/v1 ',
          config: '{"timeout":30}',
        },
        RESOURCE_SCOPE.USER,
      ),
    ).toEqual({
      name: 'Personal Provider',
      baseUrl: 'https://api.example.com/v1',
      config: '{"timeout":30}',
      ownerScope: RESOURCE_SCOPE.USER,
    });

    const updatePayload = buildProviderPayload({
      name: 'Personal Provider',
      baseUrl: 'https://api.example.com/v1',
    });
    expect(updatePayload).not.toHaveProperty('ownerScope');
  });

  it('parses and serializes route form values', () => {
    expect(parseReasoningLevels('["low","high"]')).toEqual(['low', 'high']);
    expect(parseReasoningLevels('invalid')).toEqual([]);
    expect(parseReasoningLevels(null)).toEqual([]);

    expect(buildRouteFormInitialValues(null)).toEqual({
      weight: ROUTE_FORM_DEFAULTS.WEIGHT,
      completionProtocol: COMPLETION_PROTOCOL.STRICT_FINISH,
      reasoningSetting: REASONING_SETTING.INHERIT,
      reasoningLevels: [],
      reasoningAnswerReserveRatio:
        ROUTE_FORM_DEFAULTS.REASONING_RESERVE_RATIO,
      supportsAttachment: ROUTE_FORM_DEFAULTS.SUPPORTS_ATTACHMENT,
      isDefault: ROUTE_FORM_DEFAULTS.IS_DEFAULT,
    });

    expect(
      buildRouteFormInitialValues({
        id: 9,
        providerId: 3,
        modelName: 'model-a',
        weight: 80,
        fallbackIds: '1, 2',
        maxInputTokens: 128000,
        maxOutputTokens: 8192,
        supportsAttachment: true,
        completionProtocol: COMPLETION_PROTOCOL.IMPLICIT_TEXT,
        reasoningSupported: true,
        reasoningLevels: '["low","max"]',
        reasoningAnswerReserveRatio: 0.35,
        isDefault: true,
      }),
    ).toEqual({
      providerId: 3,
      modelName: 'model-a',
      weight: 80,
      fallbackIds: [1, 2],
      maxInputTokens: 128,
      maxOutputTokens: 8,
      supportsAttachment: true,
      completionProtocol: COMPLETION_PROTOCOL.IMPLICIT_TEXT,
      reasoningSetting: REASONING_SETTING.ENABLED,
      reasoningLevels: ['low', 'max'],
      reasoningAnswerReserveRatio: 0.35,
      isDefault: true,
    });
  });

  it('builds route payloads with token units and reasoning settings', () => {
    expect(
      buildRoutePayload({
        providerId: 3,
        modelName: ' model-a ',
        weight: 80,
        fallbackIds: [1, 2],
        maxInputTokens: 128,
        maxOutputTokens: 8,
        supportsAttachment: true,
        completionProtocol: COMPLETION_PROTOCOL.IMPLICIT_TEXT,
        reasoningSetting: REASONING_SETTING.ENABLED,
        reasoningLevels: ['low', 'max'],
        reasoningAnswerReserveRatio: 0.35,
        isDefault: true,
      }),
    ).toEqual({
      providerId: 3,
      modelName: 'model-a',
      weight: 80,
      fallbackIds: '1,2',
      maxInputTokens: 128000,
      maxOutputTokens: 8000,
      supportsAttachment: true,
      completionProtocol: COMPLETION_PROTOCOL.IMPLICIT_TEXT,
      reasoningSupported: true,
      reasoningMode: REASONING_MODE.LEVELS,
      reasoningLevels: '["low","max"]',
      reasoningAnswerReserveRatio: 0.35,
      isDefault: true,
    });

    expect(
      buildRoutePayload({
        providerId: 3,
        modelName: 'model-b',
        maxInputTokens: 64,
        maxOutputTokens: 4,
        reasoningSetting: REASONING_SETTING.INHERIT,
      }),
    ).toEqual({
      providerId: 3,
      modelName: 'model-b',
      weight: ROUTE_FORM_DEFAULTS.WEIGHT,
      fallbackIds: undefined,
      maxInputTokens: 64000,
      maxOutputTokens: 4000,
      supportsAttachment: false,
      completionProtocol: COMPLETION_PROTOCOL.STRICT_FINISH,
      reasoningSupported: null,
      reasoningMode: undefined,
      reasoningLevels: undefined,
      reasoningAnswerReserveRatio: undefined,
      isDefault: false,
    });

    expect(
      buildRoutePayload({
        providerId: 3,
        modelName: 'model-c',
        maxInputTokens: 64,
        maxOutputTokens: 4,
        reasoningSetting: REASONING_SETTING.DISABLED,
      }).reasoningSupported,
    ).toBe(false);
  });

  it('keeps the route company and leaves the default to the backend', () => {
    const route = { id: 9, providerId: 3, modelName: 'model-a' };
    expect(
      buildRouteFormInitialValues({ ...route, company: 'openai' }).company,
    ).toBe('openai');
    expect(buildRouteFormInitialValues(null).company).toBeUndefined();

    const values = {
      providerId: 3,
      modelName: 'model-a',
      maxInputTokens: 64,
      maxOutputTokens: 4,
    };
    expect(buildRoutePayload({ ...values, company: 'openai' }).company).toBe(
      'openai',
    );
    expect(
      JSON.parse(JSON.stringify(buildRoutePayload(values))),
    ).not.toHaveProperty('company');
  });

  it('builds company options with the local name first', () => {
    const companies = [
      { value: 'company-a', nameEn: 'Company A', nameCn: 'Local A' },
      { value: 'company-b', nameEn: 'Company B', nameCn: 'Company B' },
    ];
    expect(buildCompanyOptions(companies, true)).toEqual([
      { value: 'company-a', label: 'Company A (Local A)' },
      { value: 'company-b', label: 'Company B' },
    ]);
    expect(buildCompanyOptions(companies)).toEqual([
      { value: 'company-a', label: 'Local A (Company A)' },
      { value: 'company-b', label: 'Company B' },
    ]);
    expect(buildCompanyOptions()).toEqual([]);
  });

  it('builds scoped select options and filters fallback routes', () => {
    expect(
      buildProviderOptions([
        { id: 1, name: 'Provider A' },
        { id: 2, name: 'Provider B' },
      ]),
    ).toEqual([
      { value: 1, label: 'Provider A' },
      { value: 2, label: 'Provider B' },
    ]);
    expect(
      buildRouteOptions([
        { id: 11, providerId: 1, modelName: 'Route A' },
        { id: 12, providerId: 1, modelName: 'Route B' },
      ]),
    ).toEqual([
      { value: 11, label: 'Route A' },
      { value: 12, label: 'Route B' },
    ]);
    const options = [
      { value: 11, label: 'Route A' },
      { value: 12, label: 'Route B' },
    ];
    expect(filterFallbackOptions(options, 11)).toEqual([
      { value: 12, label: 'Route B' },
    ]);
    expect(filterFallbackOptions(options)).toEqual(options);
  });
});
