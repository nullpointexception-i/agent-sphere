-- ============================================================
-- V232: CLI Hub schema, CLI sync columns and permissions
--
-- Mirrors the MCP / Skill Hub model for CLI capabilities:
--   capability_cli_hub     published CLI snapshot (PLATFORM / ENTERPRISE)
--   capability_cli_follow  user subscription to a hub entry
--
-- capability_cli keeps the existing local capability fields and gains the
-- version / hub link / sync metadata required by install and auto-update.
--
-- This migration only inserts the two new permission codes and grants them
-- to existing built-in role templates plus their tenant-scoped copies.
-- The full role permission matrix rebuild is deferred to the later
-- data / cleanup migrations (V234 / V235).
-- ============================================================

CREATE TABLE IF NOT EXISTS capability_cli_hub (
    id                BIGSERIAL    PRIMARY KEY,
    tenant_id         BIGINT       NOT NULL,
    scope_kind        VARCHAR(20)  NOT NULL,
    source_cli_id     BIGINT       NOT NULL,
    publisher_user_id BIGINT,
    name              VARCHAR(255) NOT NULL,
    description       TEXT,
    command_template  TEXT         NOT NULL,
    param_schema      JSONB,
    working_dir       VARCHAR(512),
    compress_enabled  BOOLEAN      DEFAULT FALSE,
    access_mode       VARCHAR(32),
    security_level    VARCHAR(32),
    approval_scope    VARCHAR(32),
    version           INT          NOT NULL DEFAULT 1,
    source_version    INT,
    install_count     INT          NOT NULL DEFAULT 0,
    follow_count      INT          NOT NULL DEFAULT 0,
    status            VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    delete_flag       SMALLINT     NOT NULL DEFAULT 0,
    created_by        VARCHAR(100),
    updated_by        VARCHAR(100),
    created_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMP    NOT NULL DEFAULT NOW()
);

ALTER TABLE capability_cli_hub
    DROP CONSTRAINT IF EXISTS ck_cli_hub_scope_kind;

ALTER TABLE capability_cli_hub
    ADD CONSTRAINT ck_cli_hub_scope_kind
        CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE'));

-- One active hub entry per local source CLI within a tenant.
CREATE UNIQUE INDEX IF NOT EXISTS uk_cli_hub_source
    ON capability_cli_hub (tenant_id, source_cli_id)
    WHERE delete_flag = 0;

CREATE INDEX IF NOT EXISTS idx_cli_hub_tenant_scope
    ON capability_cli_hub (tenant_id, scope_kind, status);

CREATE INDEX IF NOT EXISTS idx_cli_hub_source_cli
    ON capability_cli_hub (source_cli_id);

CREATE TABLE IF NOT EXISTS capability_cli_follow (
    id           BIGSERIAL PRIMARY KEY,
    tenant_id    BIGINT    NOT NULL,
    user_id      BIGINT    NOT NULL,
    hub_cli_id   BIGINT    NOT NULL,
    delete_flag  SMALLINT  NOT NULL DEFAULT 0,
    created_at   TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_cli_follow
    ON capability_cli_follow (tenant_id, user_id, hub_cli_id)
    WHERE delete_flag = 0;

CREATE INDEX IF NOT EXISTS idx_cli_follow_hub
    ON capability_cli_follow (hub_cli_id);

ALTER TABLE capability_cli ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;
ALTER TABLE capability_cli ADD COLUMN IF NOT EXISTS hub_cli_id BIGINT;
ALTER TABLE capability_cli ADD COLUMN IF NOT EXISTS auto_update BOOLEAN DEFAULT FALSE;
ALTER TABLE capability_cli ADD COLUMN IF NOT EXISTS origin_version INT;
ALTER TABLE capability_cli ADD COLUMN IF NOT EXISTS synced_at TIMESTAMP;
ALTER TABLE capability_cli ADD COLUMN IF NOT EXISTS synced_from_version INT;

CREATE INDEX IF NOT EXISTS idx_cli_owner
    ON capability_cli (tenant_id, created_by, delete_flag);

CREATE INDEX IF NOT EXISTS idx_cli_hub_ref
    ON capability_cli (hub_cli_id);

CREATE INDEX IF NOT EXISTS idx_cli_auto_update
    ON capability_cli (auto_update, hub_cli_id);

-- Permission catalogue: parent matches existing capability:cli:* buttons
-- under the "capability" menu. Sort values continue after capability:skill:*.
INSERT INTO sys_permission (name, code, type, parent_id, sort)
SELECT new_permission.name,
       new_permission.code,
       'BUTTON',
       parent_permission.id,
       new_permission.sort
FROM (
    VALUES
        ('CLI Publish', 'capability:cli:publish', 16),
        ('CLI Install', 'capability:cli:install', 17)
) AS new_permission(name, code, sort)
JOIN sys_permission parent_permission
  ON parent_permission.code = 'capability'
WHERE NOT EXISTS (
    SELECT 1
    FROM sys_permission existing_permission
    WHERE existing_permission.code = new_permission.code
);

-- Grant the new buttons to existing built-in role templates and their
-- tenant-scoped copies; ordinary tenant members need publish/install.
INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT role.id, permission.id, 'ACTIVE'
FROM sys_role role
JOIN sys_permission permission
  ON permission.code IN (
      SELECT target.code
      FROM (
          VALUES
              ('capability:cli:publish'),
              ('capability:cli:install')
      ) AS target(code)
  )
WHERE role.code IN ('USER', 'ORG_ADMIN', 'ENTERPRISE_ADMIN')
  AND NOT EXISTS (
      SELECT 1
      FROM sys_role_permission existing_grant
      WHERE existing_grant.role_id = role.id
        AND existing_grant.permission_id = permission.id
  );
