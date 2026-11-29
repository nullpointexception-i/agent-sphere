-- Application management permissions and scene lookup index.

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '应用管理', 'application', 'MENU', NULL, 13
WHERE NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '查看应用', 'application:read', 'BUTTON', id, 1
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:read');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '新建应用', 'application:create', 'BUTTON', id, 2
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:create');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '编辑应用', 'application:update', 'BUTTON', id, 3
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:update');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '删除应用', 'application:delete', 'BUTTON', id, 4
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:delete');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '管理租户应用', 'application:tenant:manage', 'BUTTON', id, 5
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:tenant:manage');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '管理应用成员', 'application:member:manage', 'BUTTON', id, 6
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:member:manage');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '查看场景', 'application:scene:read', 'BUTTON', id, 7
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:scene:read');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '新建场景', 'application:scene:create', 'BUTTON', id, 8
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:scene:create');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '编辑场景', 'application:scene:update', 'BUTTON', id, 9
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:scene:update');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '删除场景', 'application:scene:delete', 'BUTTON', id, 10
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:scene:delete');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT '校验场景配置', 'application:scene:validate', 'BUTTON', id, 11
FROM sys_permission WHERE code = 'application'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'application:scene:validate');

-- Tenant administrators and platform administrators can manage every app in scope.
INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT r.id, p.id, 'ACTIVE'
FROM sys_role r
CROSS JOIN sys_permission p
WHERE r.code IN ('ADMIN', 'TENANT_ADMIN')
  AND (p.code = 'application' OR p.code LIKE 'application:%')
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_permission rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Ordinary users keep owner-scoped app management, matching the existing API behaviour.
INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT r.id, p.id, 'ACTIVE'
FROM sys_role r
CROSS JOIN sys_permission p
WHERE r.code = 'USER'
  AND p.code IN (
      'application',
      'application:read',
      'application:create',
      'application:update',
      'application:delete',
      'application:member:manage',
      'application:scene:read',
      'application:scene:create',
      'application:scene:update',
      'application:scene:delete',
      'application:scene:validate'
  )
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_permission rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

CREATE INDEX IF NOT EXISTS idx_biz_application_scene_manage
    ON biz_application_scene (tenant_id, status, scene_type)
    WHERE delete_flag = FALSE;
