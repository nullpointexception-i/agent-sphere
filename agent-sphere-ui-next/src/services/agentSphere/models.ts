import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';
import type { PageParams, PageResult } from './types';

export const modelApi = {
  routes: (
    params: { providerId?: number; keyword?: string; scope?: string } = {},
    options?: RequestOptions,
  ) => request<any[]>(API_PATHS.MODEL_ROUTES, { ...options, params }),
  systemRoutes: () => request<any[]>(API_PATHS.MODEL_ROUTES_SYSTEM),
  defaultRoute: () => request<any>(API_PATHS.MODEL_ROUTES_DEFAULT),
  routeDetail: (id: number) => request<any>(API_PATHS.MODEL_ROUTE_DETAIL(id)),
  createRoute: (data: any) => request<any>(API_PATHS.MODEL_ROUTES, { method: 'POST', data }),
  updateRoute: (id: number, data: any) =>
    request<any>(API_PATHS.MODEL_ROUTE_DETAIL(id), { method: 'PUT', data }),
  setDefaultRoute: (id: number) =>
    request<any>(API_PATHS.MODEL_ROUTE_DEFAULT(id), { method: 'PUT' }),
  deleteRoute: (id: number) => request<void>(API_PATHS.MODEL_ROUTE_DETAIL(id), { method: 'DELETE' }),
  providerPage: (
    params: PageParams & { scope?: string },
    options?: RequestOptions,
  ) =>
    request<PageResult<any>>(API_PATHS.MODEL_PROVIDERS_PAGE, {
      ...options,
      params,
    }),
  providers: (
    keyword?: string,
    options?: RequestOptions & { scope?: string },
    scope?: string,
  ) => {
    const { scope: optionScope, ...requestOptions } = options || {};
    return request<any[]>(API_PATHS.MODEL_PROVIDERS, {
      ...requestOptions,
      params: { keyword, scope: scope ?? optionScope },
    });
  },
  providerDetail: (id: number) => request<any>(API_PATHS.MODEL_PROVIDER_DETAIL(id)),
  createProvider: (data: any, scope?: string) =>
    request<any>(API_PATHS.MODEL_PROVIDERS, { method: 'POST', data, params: { scope } }),
  updateProvider: (id: number, data: any) =>
    request<any>(API_PATHS.MODEL_PROVIDER_DETAIL(id), { method: 'PUT', data }),
  deleteProvider: (id: number) =>
    request<void>(API_PATHS.MODEL_PROVIDER_DETAIL(id), { method: 'DELETE' }),
  setActiveKey: (providerId: number, apiKeyId: number | null) =>
    request<void>(API_PATHS.MODEL_PROVIDER_ACTIVE_KEY(providerId), {
      method: 'PUT',
      data: { apiKeyId },
    }),
  companies: () => request<any[]>(API_PATHS.MODEL_PROVIDERS_COMPANIES),
  apiKeys: (providerId: number, keyword?: string, options?: RequestOptions) =>
    request<any[]>(API_PATHS.MODEL_API_KEYS, {
      ...options,
      params: { providerId, keyword },
    }),
  createApiKey: (data: { providerId: number; alias?: string; keyValue: string; expiresAt?: string }) =>
    request<any>(API_PATHS.MODEL_API_KEYS, { method: 'POST', data }),
  updateApiKey: (id: number, data: any) =>
    request<any>(API_PATHS.MODEL_API_KEY_DETAIL(id), { method: 'PUT', data }),
  deleteApiKey: (id: number) =>
    request<void>(API_PATHS.MODEL_API_KEY_DETAIL(id), { method: 'DELETE' }),
};
