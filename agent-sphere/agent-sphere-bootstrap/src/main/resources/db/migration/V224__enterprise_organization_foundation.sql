-- ============================================================
-- V224: Enterprise / organization tenant foundation
--
-- Model:
--   Platform (id=1) -> Enterprise (tenant_kind=ENTERPRISE)
--                   -> Organization (tenant_kind=ORGANIZATION, multi-level)
--
-- Existing non-platform tenant roots remain enterprises so current data and
-- users keep working; descendants of an enterprise become organizations.
-- ============================================================

ALTER TABLE sys_tenant ADD COLUMN IF NOT EXISTS tenant_kind VARCHAR(20);
ALTER TABLE sys_tenant ADD COLUMN IF NOT EXISTS root_enterprise_id BIGINT;
ALTER TABLE sys_tenant ADD COLUMN IF NOT EXISTS path VARCHAR(500);
ALTER TABLE sys_tenant ADD COLUMN IF NOT EXISTS depth INT;

-- Platform tenant is the only root.
UPDATE sys_tenant
SET tenant_kind = 'PLATFORM',
    root_enterprise_id = NULL,
    path = '/1/',
    depth = 0
WHERE id = 1;

-- Existing top-level tenants under the platform are enterprises; deeper
-- existing descendants are organizations with a recomputed path.
WITH RECURSIVE tenant_tree AS (
    SELECT
        t.id,
        t.pid,
        1 AS depth,
        ('/1/' || t.id || '/')::VARCHAR(500) AS path,
        t.id AS root_enterprise_id
    FROM sys_tenant t
    WHERE t.id <> 1
      AND (t.pid = 1 OR t.pid IS NULL)
    UNION ALL
    SELECT
        c.id,
        c.pid,
        tenant_tree.depth + 1,
        (tenant_tree.path || c.id || '/')::VARCHAR(500),
        tenant_tree.root_enterprise_id
    FROM sys_tenant c
    JOIN tenant_tree ON c.pid = tenant_tree.id
    WHERE c.id <> 1
      AND tenant_tree.depth < 32
      AND POSITION('/' || c.id || '/' IN tenant_tree.path) = 0
)
UPDATE sys_tenant t
SET tenant_kind = CASE
        WHEN tenant_tree.depth = 1 THEN 'ENTERPRISE'
        ELSE 'ORGANIZATION'
    END,
    root_enterprise_id = tenant_tree.root_enterprise_id,
    path = tenant_tree.path,
    depth = tenant_tree.depth
FROM tenant_tree
WHERE t.id = tenant_tree.id;

-- Defensive fallback for orphaned/cyclic legacy rows so new constraints hold.
UPDATE sys_tenant
SET pid = 1,
    tenant_kind = 'ENTERPRISE',
    root_enterprise_id = id,
    path = ('/1/' || id || '/')::VARCHAR(500),
    depth = 1
WHERE id <> 1
  AND tenant_kind IS NULL;

ALTER TABLE sys_tenant ALTER COLUMN tenant_kind SET NOT NULL;
ALTER TABLE sys_tenant ALTER COLUMN path SET NOT NULL;
ALTER TABLE sys_tenant ALTER COLUMN depth SET NOT NULL;

ALTER TABLE sys_tenant DROP CONSTRAINT IF EXISTS ck_sys_tenant_kind;
ALTER TABLE sys_tenant ADD CONSTRAINT ck_sys_tenant_kind
    CHECK (tenant_kind IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION'));

ALTER TABLE sys_tenant DROP CONSTRAINT IF EXISTS ck_sys_tenant_platform_root;
ALTER TABLE sys_tenant ADD CONSTRAINT ck_sys_tenant_platform_root
    CHECK (
        (id = 1 AND tenant_kind = 'PLATFORM' AND pid IS NULL)
        OR (id <> 1 AND tenant_kind <> 'PLATFORM')
    );

ALTER TABLE sys_tenant DROP CONSTRAINT IF EXISTS ck_sys_tenant_enterprise_parent;
ALTER TABLE sys_tenant ADD CONSTRAINT ck_sys_tenant_enterprise_parent
    CHECK (tenant_kind <> 'ENTERPRISE' OR pid = 1);

ALTER TABLE sys_tenant DROP CONSTRAINT IF EXISTS ck_sys_tenant_org_parent;
ALTER TABLE sys_tenant ADD CONSTRAINT ck_sys_tenant_org_parent
    CHECK (tenant_kind <> 'ORGANIZATION' OR (pid IS NOT NULL AND pid <> 1));

ALTER TABLE sys_tenant DROP CONSTRAINT IF EXISTS ck_sys_tenant_root_enterprise;
ALTER TABLE sys_tenant ADD CONSTRAINT ck_sys_tenant_root_enterprise
    CHECK (
        (tenant_kind = 'PLATFORM' AND root_enterprise_id IS NULL)
        OR (tenant_kind <> 'PLATFORM' AND root_enterprise_id IS NOT NULL)
    );

CREATE INDEX IF NOT EXISTS idx_sys_tenant_kind
    ON sys_tenant (tenant_kind);

CREATE INDEX IF NOT EXISTS idx_sys_tenant_root_enterprise
    ON sys_tenant (root_enterprise_id);

CREATE INDEX IF NOT EXISTS idx_sys_tenant_path
    ON sys_tenant (path);

CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_tenant_path
    ON sys_tenant (path) WHERE delete_flag = 0;

-- ------------------------------------------------------------
-- Permission catalogue: enterprise and organization groups
-- ------------------------------------------------------------
INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise', 'admin:enterprise', 'MENU', p.id, 9
FROM sys_permission p
WHERE p.code = 'admin'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise read', 'admin:enterprise:read', 'BUTTON', p.id, 1
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:read');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise create', 'admin:enterprise:create', 'BUTTON', p.id, 2
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:create');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise update', 'admin:enterprise:update', 'BUTTON', p.id, 3
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:update');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise delete', 'admin:enterprise:delete', 'BUTTON', p.id, 4
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:delete');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise assign', 'admin:enterprise:assign', 'BUTTON', p.id, 5
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:assign');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise SSO read', 'admin:enterprise:identity-provider:read', 'BUTTON', p.id, 6
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:identity-provider:read');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise SSO create', 'admin:enterprise:identity-provider:create', 'BUTTON', p.id, 7
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:identity-provider:create');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise SSO update', 'admin:enterprise:identity-provider:update', 'BUTTON', p.id, 8
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:identity-provider:update');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise SSO delete', 'admin:enterprise:identity-provider:delete', 'BUTTON', p.id, 9
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:identity-provider:delete');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Enterprise audit read', 'admin:enterprise:audit-log:read', 'BUTTON', p.id, 10
FROM sys_permission p
WHERE p.code = 'admin:enterprise'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:enterprise:audit-log:read');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Organization', 'admin:organization', 'MENU', p.id, 10
FROM sys_permission p
WHERE p.code = 'admin'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:organization');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Organization read', 'admin:organization:read', 'BUTTON', p.id, 1
FROM sys_permission p
WHERE p.code = 'admin:organization'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:organization:read');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Organization create', 'admin:organization:create', 'BUTTON', p.id, 2
FROM sys_permission p
WHERE p.code = 'admin:organization'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:organization:create');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Organization update', 'admin:organization:update', 'BUTTON', p.id, 3
FROM sys_permission p
WHERE p.code = 'admin:organization'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:organization:update');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Organization delete', 'admin:organization:delete', 'BUTTON', p.id, 4
FROM sys_permission p
WHERE p.code = 'admin:organization'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:organization:delete');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Organization assign', 'admin:organization:assign', 'BUTTON', p.id, 5
FROM sys_permission p
WHERE p.code = 'admin:organization'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:organization:assign');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Organization audit read', 'admin:organization:audit-log:read', 'BUTTON', p.id, 6
FROM sys_permission p
WHERE p.code = 'admin:organization'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'admin:organization:audit-log:read');

INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT 'Create child organization', 'org:create-child', 'BUTTON', p.id, 7
FROM sys_permission p
WHERE p.code = 'admin:organization'
  AND NOT EXISTS (SELECT 1 FROM sys_permission WHERE code = 'org:create-child');

-- Platform administrator role receives the new enterprise management group.
INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT r.id, p.id, 'ACTIVE'
FROM sys_role r
JOIN sys_permission p ON p.code IN (
    'admin:enterprise',
    'admin:enterprise:read',
    'admin:enterprise:create',
    'admin:enterprise:update',
    'admin:enterprise:delete',
    'admin:enterprise:assign',
    'admin:enterprise:identity-provider:read',
    'admin:enterprise:identity-provider:create',
    'admin:enterprise:identity-provider:update',
    'admin:enterprise:identity-provider:delete',
    'admin:enterprise:audit-log:read'
)
WHERE r.code = 'ADMIN'
  AND r.tenant_id IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_permission rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- ------------------------------------------------------------
-- Role templates: ENTERPRISE_ADMIN and ORG_ADMIN
-- ------------------------------------------------------------
INSERT INTO sys_role (name, code, tenant_id, description, status)
SELECT 'Enterprise Admin', 'ENTERPRISE_ADMIN', NULL,
       'Enterprise administrator template', 'ACTIVE'
WHERE NOT EXISTS (
    SELECT 1 FROM sys_role
    WHERE tenant_id IS NULL AND code = 'ENTERPRISE_ADMIN'
);

INSERT INTO sys_role (name, code, tenant_id, description, status)
SELECT 'Organization Admin', 'ORG_ADMIN', NULL,
       'Organization administrator template', 'ACTIVE'
WHERE NOT EXISTS (
    SELECT 1 FROM sys_role
    WHERE tenant_id IS NULL AND code = 'ORG_ADMIN'
);

-- Migrate existing TENANT_ADMIN roles to the new enterprise/organization roles.
UPDATE sys_role r
SET code = 'ENTERPRISE_ADMIN',
    name = 'Enterprise Admin',
    updated_at = NOW()
FROM sys_tenant t
WHERE r.tenant_id = t.id
  AND r.code = 'TENANT_ADMIN'
  AND t.tenant_kind = 'ENTERPRISE'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role x
      WHERE x.tenant_id = r.tenant_id AND x.code = 'ENTERPRISE_ADMIN'
  );

UPDATE sys_role r
SET code = 'ORG_ADMIN',
    name = 'Organization Admin',
    updated_at = NOW()
FROM sys_tenant t
WHERE r.tenant_id = t.id
  AND r.code = 'TENANT_ADMIN'
  AND t.tenant_kind = 'ORGANIZATION'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role x
      WHERE x.tenant_id = r.tenant_id AND x.code = 'ORG_ADMIN'
  );

-- Ensure every enterprise and organization has its admin role (for example BOLE).
INSERT INTO sys_role (name, code, tenant_id, description, status)
SELECT 'Enterprise Admin', 'ENTERPRISE_ADMIN', t.id,
       'Enterprise administrator for ' || t.name, 'ACTIVE'
FROM sys_tenant t
WHERE t.id <> 1
  AND t.delete_flag = 0
  AND t.tenant_kind = 'ENTERPRISE'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role r
      WHERE r.tenant_id = t.id AND r.code IN ('ENTERPRISE_ADMIN', 'TENANT_ADMIN')
  );

INSERT INTO sys_role (name, code, tenant_id, description, status)
SELECT 'Organization Admin', 'ORG_ADMIN', t.id,
       'Organization administrator for ' || t.name, 'ACTIVE'
FROM sys_tenant t
WHERE t.id <> 1
  AND t.delete_flag = 0
  AND t.tenant_kind = 'ORGANIZATION'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role r
      WHERE r.tenant_id = t.id AND r.code IN ('ORG_ADMIN', 'TENANT_ADMIN')
  );

-- Rebuild ENTERPRISE_ADMIN template permissions:
-- all business and tenant-scoped admin permissions except platform-only groups.
DELETE FROM sys_role_permission rp
USING sys_role r
WHERE rp.role_id = r.id
  AND r.tenant_id IS NULL
  AND r.code = 'ENTERPRISE_ADMIN';

INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT r.id, p.id, 'ACTIVE'
FROM sys_role r
CROSS JOIN sys_permission p
WHERE r.tenant_id IS NULL
  AND r.code = 'ENTERPRISE_ADMIN'
  AND NOT (
      p.code = 'admin:enterprise'
      OR p.code IN (
          'admin:enterprise:read',
          'admin:enterprise:create',
          'admin:enterprise:update',
          'admin:enterprise:delete',
          'admin:enterprise:assign'
      )
      OR p.code = 'admin:settings' OR p.code LIKE 'admin:settings:%'
      OR p.code = 'admin:dictionary' OR p.code LIKE 'admin:dictionary:%'
      OR p.code = 'admin:permission' OR p.code LIKE 'admin:permission:%'
      OR p.code = 'admin:identity-provider' OR p.code LIKE 'admin:identity-provider:%'
      OR p.code = 'admin:audit-log' OR p.code LIKE 'admin:audit-log:%'
  );

-- Rebuild ORG_ADMIN template permissions:
-- business permissions and member/role/organization management, but no
-- enterprise administration, platform administration or child creation by default.
DELETE FROM sys_role_permission rp
USING sys_role r
WHERE rp.role_id = r.id
  AND r.tenant_id IS NULL
  AND r.code = 'ORG_ADMIN';

INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT r.id, p.id, 'ACTIVE'
FROM sys_role r
CROSS JOIN sys_permission p
WHERE r.tenant_id IS NULL
  AND r.code = 'ORG_ADMIN'
  AND p.code <> 'org:create-child'
  AND NOT (
      p.code = 'admin:enterprise' OR p.code LIKE 'admin:enterprise:%'
      OR p.code = 'admin:organization:create'
      OR p.code = 'admin:organization:delete'
      OR p.code = 'admin:tenant:create'
      OR p.code = 'admin:tenant:delete'
      OR p.code = 'admin:settings' OR p.code LIKE 'admin:settings:%'
      OR p.code = 'admin:dictionary' OR p.code LIKE 'admin:dictionary:%'
      OR p.code = 'admin:permission' OR p.code LIKE 'admin:permission:%'
      OR p.code = 'admin:identity-provider' OR p.code LIKE 'admin:identity-provider:%'
      OR p.code = 'admin:audit-log' OR p.code LIKE 'admin:audit-log:%'
  );

-- Sync tenant-scoped ENTERPRISE_ADMIN / ORG_ADMIN roles from their templates.
DELETE FROM sys_role_permission rp
USING sys_role r
WHERE rp.role_id = r.id
  AND r.tenant_id IS NOT NULL
  AND r.code IN ('ENTERPRISE_ADMIN', 'ORG_ADMIN');

INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT tr.id, tp.permission_id, 'ACTIVE'
FROM sys_role tr
JOIN sys_role gr
  ON gr.tenant_id IS NULL
 AND gr.code = tr.code
JOIN sys_role_permission tp
  ON tp.role_id = gr.id
WHERE tr.tenant_id IS NOT NULL
  AND tr.code IN ('ENTERPRISE_ADMIN', 'ORG_ADMIN')
  AND NOT EXISTS (
      SELECT 1 FROM sys_role_permission x
      WHERE x.role_id = tr.id AND x.permission_id = tp.permission_id
  );
