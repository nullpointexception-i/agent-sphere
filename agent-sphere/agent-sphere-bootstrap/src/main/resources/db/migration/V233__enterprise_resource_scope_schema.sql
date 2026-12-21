-- ============================================================
-- V233: Enterprise resource scope schema for Completions and calls
--
-- Completions are enterprise-shared resources. Existing rows take the
-- ENTERPRISE default; personal / organization rows are canonicalized and
-- archived by the V234 data migration.
--
-- Call records keep both tenants:
--   tenant_id        execution / owning tenant
--   caller_tenant_id tenant resolved from the external tenantCode
--
-- The final partial unique index on agent_completions
-- (tenant_id, business_type) WHERE delete_flag = 0 is intentionally
-- deferred to V235 after V234 archives historical duplicates and aligns
-- canonical rows to the enterprise root tenant.
--
-- Full role permission matrix rebuild is also deferred to the later
-- data / cleanup migrations (V234 / V235).
-- ============================================================

ALTER TABLE agent_completions
    ADD COLUMN IF NOT EXISTS owner_scope VARCHAR(16) NOT NULL DEFAULT 'ENTERPRISE';

ALTER TABLE agent_completions_call
    ADD COLUMN IF NOT EXISTS caller_tenant_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_completions_scope_business
    ON agent_completions (tenant_id, owner_scope, business_type, status);

CREATE INDEX IF NOT EXISTS idx_completions_call_completions
    ON agent_completions_call (completions_id);

CREATE INDEX IF NOT EXISTS idx_completions_call_caller_tenant
    ON agent_completions_call (caller_tenant_id);
