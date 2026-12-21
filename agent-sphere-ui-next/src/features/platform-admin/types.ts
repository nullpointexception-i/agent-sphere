export interface Tenant {
  id: number;
  code: string;
  name: string;
  pid?: number | null;
  parentName?: string | null;
  tenantKind?: string | null;
  rootEnterpriseId?: number | null;
  path?: string | null;
  depth?: number | null;
  sortOrder?: number | null;
  status?: string | null;
  remark?: string | null;
  currentInstanceId?: number | null;
  createdAt?: string | null;
  organizationCount?: number | null;
  memberCount?: number | null;
  providerCount?: number | null;
  routeCount?: number | null;
  instanceCount?: number | null;
  manageable?: boolean;
  children?: Tenant[];
}

export interface UserTenantAssignment {
  tenantId: number;
  tenantCode?: string | null;
  tenantName?: string | null;
  tenantStatus?: string | null;
  visibility?: string | null;
  isCurrent?: boolean | null;
  manageable?: boolean | null;
  currentInstanceId?: number | null;
}

export interface RoleDetail {
  id: number;
  code?: string | null;
  name?: string | null;
  tenantId?: number | null;
  tenantName?: string | null;
  platformRole?: boolean | null;
}

export interface AdminUser {
  id: number;
  username?: string | null;
  displayName?: string | null;
  englishName?: string | null;
  email?: string | null;
  status?: string | null;
  roles?: string[];
  roleDetails?: RoleDetail[];
  currentTenantId?: number | null;
  currentTenantName?: string | null;
  lastLoginAt?: string | null;
  ssoProviderCode?: string | null;
  ssoSubject?: string | null;
}

export interface Role {
  id: number;
  name: string;
  code: string;
  tenantId?: number | null;
  tenantName?: string | null;
  platformRole?: boolean | null;
  description?: string | null;
  createdAt?: string | null;
  permissionIds?: number[];
}

export interface PermissionNode {
  id: number;
  name: string;
  code: string;
  type?: string | null;
  parentId?: number | null;
  sort?: number | null;
  description?: string | null;
  createdAt?: string | null;
  children?: PermissionNode[];
  assigned?: boolean;
}

export interface IdentityProvider {
  id: number;
  code: string;
  type?: string | null;
  name: string;
  issuer?: string | null;
  clientId?: string | null;
  clientSecret?: string | null;
  hasSecret?: boolean | null;
  authorizationEndpoint?: string | null;
  tokenEndpoint?: string | null;
  jwksUrl?: string | null;
  scopes?: string | null;
  claimMappings?: string | null;
  defaultRoleId?: number | null;
  defaultOrgId?: number | null;
  defaultOrgName?: string | null;
  tenantId?: number | null;
  tenantName?: string | null;
  scopeKind?: string | null;
  enabled?: boolean | null;
  status?: string | null;
  remark?: string | null;
  createdAt?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface SystemConfigItem {
  configGroup?: string | null;
  configKey: string;
  configValue?: string | null;
  secret?: boolean;
  description?: string | null;
}

export interface PlatformHubEntry {
  id: number;
  tenantId?: number;
  scopeKind?: string | null;
  sourceMcpId?: number | null;
  sourceSkillId?: number | null;
  sourceCliId?: number | null;
  publisherUserId?: number | null;
  publisherName?: string | null;
  name?: string | null;
  description?: string | null;
  version?: number | null;
  sourceVersion?: number | null;
  installCount?: number | null;
  followCount?: number | null;
  followed?: boolean | null;
  mine?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface DictionaryItem {
  id: number;
  dicType: string;
  code: string;
  nameCn: string;
  nameEn: string;
  sortNo?: number | null;
  status?: string | null;
  remark?: string | null;
}

export interface AuditLogItem {
  id: number;
  userId?: number | null;
  username?: string | null;
  action?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  detail?: string | null;
  ipAddress?: string | null;
  success?: boolean;
  errorMessage?: string | null;
  createdAt?: string | null;
}
