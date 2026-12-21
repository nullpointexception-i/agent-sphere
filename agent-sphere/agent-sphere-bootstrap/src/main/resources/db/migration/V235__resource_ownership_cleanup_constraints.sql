-- ============================================================
-- V235: Resource ownership cleanup, final constraints and indexes
--
-- Run after V234 has canonicalized and archived legacy data.
-- Drops obsolete columns/constraints/indexes and installs the final
-- uniqueness and query indexes.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Drop obsolete legacy columns
-- ------------------------------------------------------------
ALTER TABLE biz_application DROP COLUMN IF EXISTS visibility;
ALTER TABLE agent_identity_provider DROP COLUMN IF EXISTS resource_template;

-- ------------------------------------------------------------
-- 2. Retire legacy user.resource-template configuration
-- ------------------------------------------------------------
UPDATE agent_system_config config
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE config.config_key = 'user.resource-template'
  AND config.delete_flag = 0;

-- ------------------------------------------------------------
-- 3. Hub scope_kind constraints and source uniqueness
-- ------------------------------------------------------------
ALTER TABLE capability_mcp_hub
    DROP CONSTRAINT IF EXISTS ck_mcp_hub_scope_kind;

ALTER TABLE capability_mcp_hub
    ADD CONSTRAINT ck_mcp_hub_scope_kind
        CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE'));

ALTER TABLE capability_skill_hub
    DROP CONSTRAINT IF EXISTS ck_skill_hub_scope_kind;

ALTER TABLE capability_skill_hub
    ADD CONSTRAINT ck_skill_hub_scope_kind
        CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE'));

CREATE UNIQUE INDEX IF NOT EXISTS uk_mcp_hub_source
    ON capability_mcp_hub (tenant_id, source_mcp_id)
    WHERE delete_flag = 0 AND source_mcp_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uk_skill_hub_source
    ON capability_skill_hub (tenant_id, source_skill_id)
    WHERE delete_flag = 0 AND source_skill_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mcp_hub_tenant_scope
    ON capability_mcp_hub (tenant_id, scope_kind, status);

CREATE INDEX IF NOT EXISTS idx_skill_hub_tenant_scope
    ON capability_skill_hub (tenant_id, scope_kind);

-- ------------------------------------------------------------
-- 4. Completions final uniqueness
-- ------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uk_completions_tenant_business_type
    ON agent_completions (tenant_id, business_type)
    WHERE delete_flag = 0
      AND business_type IS NOT NULL
      AND business_type <> '';

CREATE INDEX IF NOT EXISTS idx_completions_scope_business
    ON agent_completions (tenant_id, owner_scope, business_type, status);

-- ------------------------------------------------------------
-- 5. Model provider / route final uniqueness and query indexes
-- ------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uk_provider_enterprise_name
    ON agent_model_provider (tenant_id, name)
    WHERE delete_flag = 0
      AND owner_scope = 'ENTERPRISE';

CREATE UNIQUE INDEX IF NOT EXISTS uk_provider_user_name
    ON agent_model_provider (tenant_id, created_by, name)
    WHERE delete_flag = 0
      AND owner_scope = 'USER';

CREATE INDEX IF NOT EXISTS idx_provider_tenant_scope_creator
    ON agent_model_provider (tenant_id, owner_scope, created_by);

DROP INDEX IF EXISTS uk_route_default_owner;

CREATE UNIQUE INDEX IF NOT EXISTS uk_route_enterprise_default
    ON agent_model_route (tenant_id)
    WHERE is_default = TRUE
      AND delete_flag = 0
      AND owner_scope = 'ENTERPRISE';

CREATE UNIQUE INDEX IF NOT EXISTS uk_route_user_default
    ON agent_model_route (tenant_id, created_by)
    WHERE is_default = TRUE
      AND delete_flag = 0
      AND owner_scope = 'USER';

CREATE INDEX IF NOT EXISTS idx_route_tenant_scope_creator
    ON agent_model_route (tenant_id, owner_scope, created_by);

-- ------------------------------------------------------------
-- 6. Instance final uniqueness and query indexes
-- ------------------------------------------------------------
DROP INDEX IF EXISTS uk_instance_group_router_tenant;
DROP INDEX IF EXISTS uk_instance_project_router_tenant;

CREATE UNIQUE INDEX IF NOT EXISTS uk_instance_enterprise_group_router
    ON agent_instance (tenant_id)
    WHERE instance_role = 'GROUP_ROUTER'
      AND delete_flag = 0
      AND owner_scope = 'ENTERPRISE';

CREATE UNIQUE INDEX IF NOT EXISTS uk_instance_enterprise_project_router
    ON agent_instance (tenant_id)
    WHERE instance_role = 'PROJECT_ROUTER'
      AND delete_flag = 0
      AND owner_scope = 'ENTERPRISE';

CREATE INDEX IF NOT EXISTS idx_instance_tenant_creator_role_status
    ON agent_instance (tenant_id, created_by, instance_role, status);

CREATE INDEX IF NOT EXISTS idx_instance_tenant_scope_role_status
    ON agent_instance (tenant_id, owner_scope, instance_role, status);

-- ------------------------------------------------------------
-- 7. Application final uniqueness and query indexes
-- ------------------------------------------------------------
DROP INDEX IF EXISTS uk_biz_application_key;

CREATE UNIQUE INDEX IF NOT EXISTS uk_biz_application_app_key
    ON biz_application (app_key)
    WHERE delete_flag = FALSE;

CREATE INDEX IF NOT EXISTS idx_biz_application_tenant_scope_status
    ON biz_application (tenant_id, owner_scope, status)
    WHERE delete_flag = FALSE;

-- ------------------------------------------------------------
-- 8. Local capability query indexes
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_mcp_owner
    ON capability_mcp (tenant_id, created_by, delete_flag);

CREATE INDEX IF NOT EXISTS idx_skill_owner
    ON capability_skill (tenant_id, created_by, delete_flag);

CREATE INDEX IF NOT EXISTS idx_cli_owner
    ON capability_cli (tenant_id, created_by, delete_flag);
