import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';

export interface SsoProvider {
  code: string;
  name: string;
}

export interface UserPreferences {
  activeInputMode?: string | null;
  defaultActiveInputMode?: string;
}

export interface TenantSwitchResult {
  currentTenantId?: number;
  currentTenantName?: string;
  token?: string;
}

export const authApi = {
  login: (username: string, password: string) =>
    request<any>(API_PATHS.AUTH_LOGIN, {
      method: 'POST',
      data: { username, password },
      skipAuth: true,
    }),
  register: (username: string, password: string, repeatPassword: string) =>
    request<any>(API_PATHS.AUTH_REGISTER, {
      method: 'POST',
      data: { username, password, repeatPassword },
      skipAuth: true,
    }),
  checkUsername: (username: string) =>
    request<boolean>(API_PATHS.AUTH_CHECK_USERNAME, { params: { username }, skipAuth: true }),
  me: () => request<any>(API_PATHS.AUTH_ME),
  logout: () => request<void>(API_PATHS.AUTH_LOGOUT, { method: 'POST' }),
  logoutAll: () => request<void>(API_PATHS.AUTH_LOGOUT_ALL, { method: 'POST' }),
  updateProfile: (data: { displayName?: string; englishName?: string; avatar?: string }) =>
    request<void>(API_PATHS.AUTH_PROFILE, { method: 'PUT', data }),
  updatePassword: (data: { oldPassword: string; newPassword: string }) =>
    request<void>(API_PATHS.AUTH_PASSWORD, { method: 'PUT', data }),
  preferences: () => request<UserPreferences>(API_PATHS.AUTH_PREFERENCES),
  updatePreferences: (activeInputMode: string | null) =>
    request<UserPreferences>(API_PATHS.AUTH_PREFERENCES, {
      method: 'PUT',
      data: { activeInputMode },
    }),
  ssoProviders: () => request<SsoProvider[]>(API_PATHS.SSO_PROVIDERS, { skipAuth: true }),
  ssoAuthorize: (provider: string, redirectUri: string) =>
    request<{ authorizeUrl: string }>(API_PATHS.SSO_AUTHORIZE, {
      params: { provider, redirect_uri: redirectUri },
      skipAuth: true,
    }),
  ssoExchange: (otc: string) =>
    request<any>(API_PATHS.SSO_EXCHANGE, {
      method: 'POST',
      data: { otc },
      skipAuth: true,
    }),
};

export const tenantApi = {
  mine: () => request<any[]>(API_PATHS.TENANTS_MINE),
  switchTenant: (tenantId: number) =>
    request<TenantSwitchResult>(API_PATHS.TENANTS_SWITCH, {
      method: 'POST',
      params: { tenantId },
    }),
};
