-- ============================================================
-- V229: Explicit document ownership scope
--
-- Existing workspace wiki documents remain team-visible by mapping
-- to their tenant kind; new personal documents use USER.
-- ============================================================

ALTER TABLE agent_document
    ADD COLUMN IF NOT EXISTS owner_scope VARCHAR(16) NOT NULL DEFAULT 'USER';

UPDATE agent_document d
SET owner_scope = CASE
        WHEN t.tenant_kind IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION') THEN t.tenant_kind
        ELSE 'TENANT'
    END
FROM sys_tenant t
WHERE d.tenant_id = t.id;

CREATE INDEX IF NOT EXISTS idx_agent_document_scope_tenant
    ON agent_document (owner_scope, tenant_id);
