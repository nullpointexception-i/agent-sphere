import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';
import type { PageParams, PageResult } from './types';

export const adminApi = {
  usersPage: (params: PageParams & { tenantId?: number; username?: string }) =>
    request<PageResult<any>>(API_PATHS.ADMIN_USERS, { params }),
  rolesPage: (params: PageParams & { tenantId?: number }) =>
    request<PageResult<any>>(API_PATHS.ADMIN_ROLES, { params }),
  rolesList: () => request<any[]>(API_PATHS.ADMIN_ROLES_ALL),
  rolesByUser: (userId: number) => request<any[]>(API_PATHS.ADMIN_ROLES_BY_USER(userId)),
  createRole: (data: any) => request<any>(API_PATHS.ADMIN_ROLES, { method: 'POST', data }),
  updateRole: (id: number, data: any) =>
    request<any>(API_PATHS.ADMIN_ROLE_DETAIL(id), { method: 'PUT', data }),
  deleteRole: (id: number) => request<void>(API_PATHS.ADMIN_ROLE_DETAIL(id), { method: 'DELETE' }),
  assignRolePermissions: (roleId: number, permissionIds: number[]) =>
    request<void>(API_PATHS.ADMIN_ROLES_ASSIGN_PERMISSIONS, {
      method: 'POST',
      data: { roleId, permissionIds },
    }),
  assignUserRoles: (userId: number, roleIds: number[]) =>
    request<void>(API_PATHS.ADMIN_ROLES_ASSIGN_USER, {
      method: 'POST',
      data: { userId, roleIds },
    }),

  permissionsPage: (params: PageParams) =>
    request<PageResult<any>>(API_PATHS.ADMIN_PERMISSIONS, { params }),
  permissionsTree: () => request<any[]>(API_PATHS.ADMIN_PERMISSIONS_TREE),
  permissionsByRole: (roleId: number) =>
    request<any[]>(API_PATHS.ADMIN_PERMISSIONS_BY_ROLE(roleId)),

  tenantsTree: () => request<any[]>(API_PATHS.TENANTS_TREE),
  tenantsList: () => request<any[]>(API_PATHS.TENANTS),
  tenantsMine: () => request<any[]>(API_PATHS.TENANTS_MINE),
  userTenantAssignments: (userId: number) =>
    request<any[]>(API_PATHS.TENANT_USER_ASSIGNMENTS(userId)),
  createTenant: (data: any) => request<any>(API_PATHS.TENANTS, { method: 'POST', data }),
  updateTenant: (id: number, data: any) =>
    request<any>(API_PATHS.TENANT_DETAIL(id), { method: 'PUT', data }),
  setTenantStatus: (id: number, status: string) =>
    request<void>(API_PATHS.TENANT_STATUS(id), { method: 'PUT', params: { status } }),
  deleteTenant: (id: number) => request<void>(API_PATHS.TENANT_DETAIL(id), { method: 'DELETE' }),
  assignTenants: (userId: number, assignments: any[]) =>
    request<any[]>(API_PATHS.TENANT_ASSIGN, {
      method: 'POST',
      data: { userId, assignments },
    }),
  enterprisesPage: (params: PageParams & { keyword?: string; status?: string }) =>
    request<PageResult<any>>(API_PATHS.ADMIN_ENTERPRISES, { params }),
  createEnterprise: (data: any) =>
    request<any>(API_PATHS.ADMIN_ENTERPRISES, { method: 'POST', data }),
  updateEnterprise: (id: number, data: any) =>
    request<any>(API_PATHS.ADMIN_ENTERPRISE_DETAIL(id), {
      method: 'PUT',
      data,
    }),
  setEnterpriseStatus: (id: number, status: string) =>
    request<void>(API_PATHS.ADMIN_ENTERPRISE_STATUS(id), {
      method: 'PUT',
      params: { status },
    }),
  deleteEnterprise: (id: number) =>
    request<void>(API_PATHS.ADMIN_ENTERPRISE_DETAIL(id), { method: 'DELETE' }),
  organizationsPage: (
    params: PageParams & {
      parentId?: number;
      keyword?: string;
      status?: string;
      all?: boolean;
    },
  ) =>
    request<PageResult<any>>(API_PATHS.ENTERPRISE_ORGANIZATIONS, { params }),
  createOrganization: (data: any) =>
    request<any>(API_PATHS.ENTERPRISE_ORGANIZATIONS, {
      method: 'POST',
      data,
    }),
  updateOrganization: (id: number, data: any) =>
    request<any>(API_PATHS.ENTERPRISE_ORGANIZATION_DETAIL(id), {
      method: 'PUT',
      data,
    }),
  setOrganizationStatus: (id: number, status: string) =>
    request<void>(API_PATHS.ENTERPRISE_ORGANIZATION_STATUS(id), {
      method: 'PUT',
      params: { status },
    }),
  deleteOrganization: (id: number) =>
    request<void>(API_PATHS.ENTERPRISE_ORGANIZATION_DETAIL(id), {
      method: 'DELETE',
    }),

  auditLogs: (
    params: PageParams & {
      username?: string;
      action?: string;
      resourceType?: string;
      startDate?: string;
      endDate?: string;
    },
  ) => request<PageResult<any>>(API_PATHS.ADMIN_AUDIT_LOGS, { params }),

  systemConfigs: () => request<any[]>(API_PATHS.SYSTEM_CONFIG),
  updateSystemConfig: (key: string, value: string) =>
    request<any>(API_PATHS.SYSTEM_CONFIG_KEY(key), { method: 'PUT', data: { value } }),

  dictionaries: (params: { type?: string; keyword?: string } = {}) =>
    request<any[]>(API_PATHS.ADMIN_DICTIONARIES, { params }),
  createDictionary: (data: any) =>
    request<any>(API_PATHS.ADMIN_DICTIONARIES, { method: 'POST', data }),
  updateDictionary: (id: number, data: any) =>
    request<any>(API_PATHS.ADMIN_DICTIONARY_DETAIL(id), { method: 'PUT', data }),
  deleteDictionary: (id: number) =>
    request<void>(API_PATHS.ADMIN_DICTIONARY_DETAIL(id), { method: 'DELETE' }),

  identityProviders: (keyword?: string) =>
    request<any[]>(API_PATHS.ADMIN_IDENTITY_PROVIDERS, { params: { keyword } }),
  identityProvidersPage: (params: PageParams & { keyword?: string }) =>
    request<PageResult<any>>(API_PATHS.ADMIN_IDENTITY_PROVIDERS_PAGE, { params }),
  createIdentityProvider: (data: any) =>
    request<any>(API_PATHS.ADMIN_IDENTITY_PROVIDERS, { method: 'POST', data }),
  updateIdentityProvider: (id: number, data: any) =>
    request<any>(API_PATHS.ADMIN_IDENTITY_PROVIDER_DETAIL(id), { method: 'PUT', data }),
  deleteIdentityProvider: (id: number) =>
    request<void>(API_PATHS.ADMIN_IDENTITY_PROVIDER_DETAIL(id), { method: 'DELETE' }),
  setIdentityProviderEnabled: (id: number, enabled: boolean) =>
    request<void>(API_PATHS.ADMIN_IDENTITY_PROVIDER_ENABLED(id), {
      method: 'PUT',
      data: { enabled },
    }),
  testIdentityProvider: (id: number) =>
    request<void>(API_PATHS.ADMIN_IDENTITY_PROVIDER_TEST(id), { method: 'POST' }),
};
