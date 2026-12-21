import { PAGINATION } from '@/constants/pagination';
import { ROUTES } from '@/constants/routes';
import { RESOURCE_SCOPE } from '@/constants/status';

export const MODELS_VIEW = {
  PERSONAL: 'personal',
  SHARED: 'shared',
} as const;

export type ModelsView = (typeof MODELS_VIEW)[keyof typeof MODELS_VIEW];

export const MODELS_SCOPE = {
  PERSONAL: RESOURCE_SCOPE.USER,
  SHARED: RESOURCE_SCOPE.ENTERPRISE,
} as const;

export const MODELS_PROVIDER_PAGE_SIZE = PAGINATION.COMPACT_PAGE_SIZE;

export const PROVIDER_FORM_LIMITS = {
  NAME_MAX: 64,
  BASE_URL_MAX: 500,
  CONFIG_MAX: 5000,
} as const;

export const ROUTE_FORM_LIMITS = {
  MODEL_NAME_MAX: 64,
  TOKEN_MIN: 1,
  WEIGHT_MIN: 0,
  WEIGHT_MAX: 1000,
  REASONING_RESERVE_MIN: 0,
  REASONING_RESERVE_MAX: 1,
  REASONING_RESERVE_STEP: 0.05,
} as const;

export const ROUTE_FORM_DEFAULTS = {
  WEIGHT: 100,
  REASONING_RESERVE_RATIO: 0.2,
  SUPPORTS_ATTACHMENT: true,
  IS_DEFAULT: false,
} as const;

export const API_KEY_FORM_LIMITS = {
  ALIAS_MAX: 255,
  KEY_VALUE_MAX: 2000,
} as const;

export const REASONING_LEVEL_OPTIONS = [
  'minimal',
  'low',
  'medium',
  'high',
  'max',
] as const;

export const REASONING_MODE = {
  LEVELS: 'levels',
} as const;

export const SHARED_RESOURCES_ROUTE_QUERY = {
  SECTION: 'sharedResources',
  TAB: 'models',
} as const;

export function buildSharedModelsAdminPath(): string {
  const { SECTION, TAB } = SHARED_RESOURCES_ROUTE_QUERY;
  return `${ROUTES.TENANT_ADMIN}?section=${SECTION}&tab=${TAB}`;
}

export const MODAL_WIDTH = {
  ROUTE_FORM: 680,
  API_KEY: 680,
} as const;
