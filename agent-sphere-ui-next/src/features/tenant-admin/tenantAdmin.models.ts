export const EMPTY_VALUE = '-';

export interface OrganizationItem {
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
  createdAt?: string | null;
  organizationCount?: number | null;
  memberCount?: number | null;
  providerCount?: number | null;
  routeCount?: number | null;
  instanceCount?: number | null;
}

export interface AdminUserRole {
  id?: number;
  code?: string;
  name?: string;
  tenantId?: number | null;
  tenantName?: string;
  platformRole?: boolean;
}

export interface AdminUser {
  id: number;
  username?: string;
  displayName?: string;
  email?: string;
  status?: string;
  roles?: string[];
  roleDetails?: AdminUserRole[];
}

export interface AdminRole {
  id: number;
  name?: string;
  code?: string;
  tenantId?: number | null;
  tenantName?: string;
  platformRole?: boolean;
  description?: string;
  createdAt?: string;
  permissionIds?: number[];
}

export interface PermissionNode {
  id: number;
  name?: string;
  code?: string;
  type?: string;
  parentId?: number | null;
  sort?: number;
  description?: string;
  assigned?: boolean;
  children?: PermissionNode[];
}

export interface HubEntry {
  id: number;
  name?: string;
  description?: string;
  publisherName?: string;
  version?: number;
  followCount?: number;
  installCount?: number;
  mine?: boolean;
  followed?: boolean;
  serverType?: string;
  capabilityKey?: string;
}

export interface ManagedApplication {
  id: number;
  appKey?: string;
  name?: string;
  description?: string;
  appType?: string;
  entryMode?: string;
  entryUrl?: string;
  visibility?: string;
  ownerName?: string;
  status?: string;
  sceneCount?: number;
  memberCount?: number;
}

export interface AuditLogRecord {
  id: number;
  userId?: number;
  username?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  detail?: string;
  ipAddress?: string;
  success?: boolean;
  errorMessage?: string;
  createdAt?: string;
}

export interface TenantMembership {
  tenantId: number;
  tenantCode?: string;
  tenantName?: string;
  tenantStatus?: string;
  tenantKind?: string | null;
  rootEnterpriseId?: number | null;
  parentId?: number | null;
  path?: string | null;
  depth?: number | null;
  pathNames?: string[];
  visibility?: string;
  isCurrent?: boolean;
  manageable?: boolean;
}

export function resolveLabelKey(
  map: Record<string, string>,
  unknownKey: string,
  value?: string | null,
): string {
  if (value && map[value]) return map[value];
  return unknownKey;
}

export function resolveUserRoles(user: AdminUser): AdminUserRole[] {
  if (user.roleDetails?.length) return user.roleDetails;
  return (user.roles || []).map((code) => ({ code }));
}

export function roleDisplayName(role: AdminUserRole | AdminRole): string {
  return role.name || role.code || EMPTY_VALUE;
}

export function roleSourceLabel(
  role: AdminUserRole | AdminRole,
  platformLabel: string,
): string | undefined {
  if (role.platformRole || role.tenantId == null) return platformLabel;
  return role.tenantName || undefined;
}

export function roleKey(
  role: AdminUserRole | AdminRole,
  index?: number,
): string {
  const id = role.id ?? role.code ?? 'role';
  const tenant = role.tenantId ?? 'scope';
  return `${id}-${tenant}-${index ?? 0}`;
}

export function collectAssignedLeafIds(nodes: PermissionNode[]): number[] {
  const ids: number[] = [];
  const visit = (list: PermissionNode[]) => {
    for (const node of list) {
      const children = node.children || [];
      if (children.length) {
        visit(children);
      } else if (node.assigned) {
        ids.push(node.id);
      }
    }
  };
  visit(nodes);
  return ids;
}

export function collectAssignableLeafIds(nodes: PermissionNode[]): number[] {
  const ids: number[] = [];
  const visit = (list: PermissionNode[]) => {
    for (const node of list) {
      const children = node.children || [];
      if (children.length) {
        visit(children);
      } else {
        ids.push(node.id);
      }
    }
  };
  visit(nodes);
  return ids;
}

export function normalizeLeafPermissionIds(
  keys: unknown[],
  assignableIds: Set<number>,
): number[] {
  const next = keys
    .map((key) => Number(key))
    .filter((id) => Number.isFinite(id) && assignableIds.has(id));
  return Array.from(new Set(next));
}

export function formatDateTime(value?: string | null, locale?: string): string {
  if (!value) return EMPTY_VALUE;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale);
}
