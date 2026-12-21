-- ============================================================
-- V227: Explicit scope for MCP / Skill Hub entries
--
-- Hub rows now carry scope_kind (PLATFORM / ENTERPRISE / ORGANIZATION)
-- plus the optional legacy TENANT value for pre-migration fallback rows.
-- ============================================================

ALTER TABLE capability_mcp_hub
    ADD COLUMN IF NOT EXISTS scope_kind VARCHAR(20) NOT NULL DEFAULT 'TENANT';

ALTER TABLE capability_skill_hub
    ADD COLUMN IF NOT EXISTS scope_kind VARCHAR(20) NOT NULL DEFAULT 'TENANT';

UPDATE capability_mcp_hub h
SET scope_kind = CASE t.tenant_kind
        WHEN 'PLATFORM' THEN 'PLATFORM'
        WHEN 'ENTERPRISE' THEN 'ENTERPRISE'
        WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
        ELSE h.scope_kind
    END
FROM sys_tenant t
WHERE h.tenant_id = t.id
  AND h.scope_kind = 'TENANT';

UPDATE capability_skill_hub h
SET scope_kind = CASE t.tenant_kind
        WHEN 'PLATFORM' THEN 'PLATFORM'
        WHEN 'ENTERPRISE' THEN 'ENTERPRISE'
        WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
        ELSE h.scope_kind
    END
FROM sys_tenant t
WHERE h.tenant_id = t.id
  AND h.scope_kind = 'TENANT';

ALTER TABLE capability_mcp_hub
    DROP CONSTRAINT IF EXISTS ck_mcp_hub_scope_kind;

ALTER TABLE capability_mcp_hub
    ADD CONSTRAINT ck_mcp_hub_scope_kind
        CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION', 'TENANT'));

ALTER TABLE capability_skill_hub
    DROP CONSTRAINT IF EXISTS ck_skill_hub_scope_kind;

ALTER TABLE capability_skill_hub
    ADD CONSTRAINT ck_skill_hub_scope_kind
        CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION', 'TENANT'));

CREATE INDEX IF NOT EXISTS idx_mcp_hub_scope_tenant
    ON capability_mcp_hub (scope_kind, tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_skill_hub_scope_tenant
    ON capability_skill_hub (scope_kind, tenant_id);
