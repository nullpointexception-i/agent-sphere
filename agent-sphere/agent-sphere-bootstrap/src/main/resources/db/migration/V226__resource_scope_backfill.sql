-- ============================================================
-- V226: Resource ownership scope for enterprise / organization resources
--
-- Existing TENANT-owned model providers, routes, instances and API keys keep
-- their owning tenant id and are mapped to the concrete scope of that tenant:
-- platform -> PLATFORM, enterprise -> ENTERPRISE, organization -> ORGANIZATION.
-- ============================================================

ALTER TABLE agent_api_key
    ADD COLUMN IF NOT EXISTS owner_scope VARCHAR(16) NOT NULL DEFAULT 'USER';

UPDATE agent_model_provider p
SET owner_scope = CASE t.tenant_kind
        WHEN 'PLATFORM' THEN 'PLATFORM'
        WHEN 'ENTERPRISE' THEN 'ENTERPRISE'
        WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
        ELSE p.owner_scope
    END
FROM sys_tenant t
WHERE p.owner_scope = 'TENANT'
  AND p.tenant_id = t.id;

UPDATE agent_model_route r
SET owner_scope = CASE t.tenant_kind
        WHEN 'PLATFORM' THEN 'PLATFORM'
        WHEN 'ENTERPRISE' THEN 'ENTERPRISE'
        WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
        ELSE r.owner_scope
    END
FROM sys_tenant t
WHERE r.owner_scope = 'TENANT'
  AND r.tenant_id = t.id;

UPDATE agent_instance i
SET owner_scope = CASE t.tenant_kind
        WHEN 'PLATFORM' THEN 'PLATFORM'
        WHEN 'ENTERPRISE' THEN 'ENTERPRISE'
        WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
        ELSE i.owner_scope
    END
FROM sys_tenant t
WHERE i.owner_scope = 'TENANT'
  AND i.tenant_id = t.id;

UPDATE agent_api_key k
SET owner_scope = p.owner_scope
FROM agent_model_provider p
WHERE k.provider_id = p.id;

CREATE INDEX IF NOT EXISTS idx_provider_scope_tenant
    ON agent_model_provider (owner_scope, tenant_id);

CREATE INDEX IF NOT EXISTS idx_route_scope_tenant
    ON agent_model_route (owner_scope, tenant_id);

CREATE INDEX IF NOT EXISTS idx_instance_scope_tenant
    ON agent_instance (owner_scope, tenant_id);

CREATE INDEX IF NOT EXISTS idx_apikey_scope_tenant
    ON agent_api_key (owner_scope, tenant_id);
