-- Restrict application deletion to platform administrators.
-- Tenant administrators keep application management but cannot delete applications.

DELETE FROM sys_role_permission rp
USING sys_role r, sys_permission p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND p.code = 'application:delete'
  AND r.code IN ('TENANT_ADMIN', 'USER');
