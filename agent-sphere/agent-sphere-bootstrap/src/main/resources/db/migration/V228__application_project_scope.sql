-- ============================================================
-- V228: Explicit owner scope for applications and projects
--
-- visibility TENANT -> concrete shared scope of the owning tenant kind;
-- visibility PRIVATE -> USER. Legacy values stay readable during transition.
-- ============================================================

ALTER TABLE biz_application
    ADD COLUMN IF NOT EXISTS owner_scope VARCHAR(16) NOT NULL DEFAULT 'USER';

ALTER TABLE pm_project
    ADD COLUMN IF NOT EXISTS owner_scope VARCHAR(16) NOT NULL DEFAULT 'USER';

UPDATE biz_application a
SET owner_scope = CASE
        WHEN a.visibility = 'PRIVATE' THEN 'USER'
        WHEN t.tenant_kind IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION') THEN t.tenant_kind
        ELSE 'TENANT'
    END
FROM sys_tenant t
WHERE a.tenant_id = t.id;

UPDATE biz_application
SET owner_scope = 'PLATFORM'
WHERE (tenant_id IS NULL OR tenant_id = 0) AND visibility <> 'PRIVATE';

UPDATE pm_project p
SET owner_scope = CASE
        WHEN p.visibility = 'PRIVATE' THEN 'USER'
        WHEN t.tenant_kind IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION') THEN t.tenant_kind
        ELSE 'TENANT'
    END
FROM sys_tenant t
WHERE p.tenant_id = t.id;

CREATE INDEX IF NOT EXISTS idx_biz_application_scope_tenant
    ON biz_application (owner_scope, tenant_id, status) WHERE delete_flag = FALSE;

CREATE INDEX IF NOT EXISTS idx_pm_project_scope_tenant
    ON pm_project (owner_scope, tenant_id, status) WHERE delete_flag = FALSE;
