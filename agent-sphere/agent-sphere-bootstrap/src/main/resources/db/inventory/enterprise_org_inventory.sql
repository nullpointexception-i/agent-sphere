-- Read-only production inventory for the enterprise/organization tenant refactor.
-- Run manually against a production snapshot before deployment. Do not execute as a Flyway migration.

-- 1. Historical auto-created SSO_* tenants that require manual confirmation.
SELECT t.id,
       t.code,
       t.name,
       t.tenant_kind,
       t.root_enterprise_id,
       t.path,
       t.depth,
       t.status,
       COUNT(DISTINCT p.id) AS identity_provider_count,
       COUNT(DISTINCT ut.user_id) AS assigned_user_count
FROM sys_tenant t
LEFT JOIN agent_identity_provider p ON p.tenant_id = t.id
LEFT JOIN sys_user_tenant ut ON ut.tenant_id = t.id AND ut.delete_flag = 0
WHERE t.delete_flag = 0
  AND t.code LIKE 'SSO\_%' ESCAPE '\'
GROUP BY t.id, t.code, t.name, t.tenant_kind, t.root_enterprise_id, t.path, t.depth, t.status
ORDER BY t.id;

-- 2. Legacy documents stored under tenant_id = 0.
SELECT COUNT(*) AS document_count
FROM agent_document
WHERE tenant_id = 0
  AND delete_flag = 0;

SELECT id, tenant_id, owner_scope, title, created_by, created_at
FROM agent_document
WHERE tenant_id = 0
  AND delete_flag = 0
ORDER BY id
LIMIT 100;

-- 3. Duplicate default/shared resources per tenant node.
SELECT tenant_id, owner_scope, COUNT(*) AS provider_count
FROM agent_model_provider
WHERE delete_flag = 0
GROUP BY tenant_id, owner_scope
HAVING COUNT(*) > 1
ORDER BY provider_count DESC, tenant_id;

SELECT tenant_id, owner_scope, COUNT(*) AS route_count
FROM agent_model_route
WHERE delete_flag = 0
GROUP BY tenant_id, owner_scope
HAVING COUNT(*) > 1
ORDER BY route_count DESC, tenant_id;

SELECT tenant_id, owner_scope, instance_role, COUNT(*) AS instance_count
FROM agent_instance
WHERE delete_flag = 0
GROUP BY tenant_id, owner_scope, instance_role
HAVING COUNT(*) > 1
ORDER BY instance_count DESC, tenant_id;

-- 4. Identity provider bindings, including the legacy BOLE provider.
SELECT p.id, p.code, p.name, p.tenant_id, t.code AS tenant_code, t.name AS tenant_name,
       p.scope_kind, p.default_org_id, p.default_role_id, p.enabled
FROM agent_identity_provider p
LEFT JOIN sys_tenant t ON t.id = p.tenant_id
WHERE p.delete_flag = 0
ORDER BY p.id;

-- 5. Enterprise/admin role holders for confirmation (for example BOLE and XIHONGSHI).
SELECT t.id AS tenant_id, t.code AS tenant_code, t.name AS tenant_name, t.tenant_kind,
       r.id AS role_id, r.code AS role_code, ur.user_id, u.username
FROM sys_tenant t
JOIN sys_role r ON r.tenant_id = t.id
LEFT JOIN sys_user_role ur ON ur.role_id = r.id
LEFT JOIN agent_user u ON u.id = ur.user_id
WHERE t.delete_flag = 0
  AND t.code IN ('BOLE', 'XIHONGSHI', 'DEFAULT')
  AND r.code IN ('ENTERPRISE_ADMIN', 'ORG_ADMIN', 'TENANT_ADMIN')
ORDER BY t.id, r.code, ur.user_id;

-- 6. Tenant hierarchy summary after backfill.
SELECT tenant_kind, depth, COUNT(*) AS tenant_count
FROM sys_tenant
WHERE delete_flag = 0
GROUP BY tenant_kind, depth
ORDER BY tenant_kind, depth;
