-- ============================================================
-- V225: Identity provider enterprise/platform scope
--
-- Identity providers now bind to an existing enterprise root (and optionally
-- a default organization) or remain platform-level providers. Creating a
-- provider no longer auto-creates a tenant.
-- ============================================================

ALTER TABLE agent_identity_provider
    ADD COLUMN IF NOT EXISTS scope_kind VARCHAR(20);

ALTER TABLE agent_identity_provider
    ADD COLUMN IF NOT EXISTS default_org_id BIGINT;

UPDATE agent_identity_provider
SET scope_kind = CASE WHEN tenant_id IS NULL THEN 'PLATFORM' ELSE 'ENTERPRISE' END
WHERE scope_kind IS NULL;

ALTER TABLE agent_identity_provider
    ALTER COLUMN scope_kind SET DEFAULT 'PLATFORM';

ALTER TABLE agent_identity_provider
    ALTER COLUMN scope_kind SET NOT NULL;

ALTER TABLE agent_identity_provider
    DROP CONSTRAINT IF EXISTS ck_identity_provider_scope_kind;

ALTER TABLE agent_identity_provider
    ADD CONSTRAINT ck_identity_provider_scope_kind
        CHECK (scope_kind IN ('PLATFORM', 'ENTERPRISE'));

ALTER TABLE agent_identity_provider
    DROP CONSTRAINT IF EXISTS ck_identity_provider_scope_tenant;

ALTER TABLE agent_identity_provider
    ADD CONSTRAINT ck_identity_provider_scope_tenant
        CHECK (
            (scope_kind = 'PLATFORM' AND tenant_id IS NULL)
            OR (scope_kind = 'ENTERPRISE' AND tenant_id IS NOT NULL)
        );

CREATE INDEX IF NOT EXISTS idx_identity_provider_default_org
    ON agent_identity_provider (default_org_id);
