-- Manual legacy data migration helper for the enterprise/organization tenant refactor.
--
-- Run only after reviewing the output of enterprise_org_inventory.sql on a backup/snapshot.
-- Recommended workflow:
--   1. Take a verified database backup.
--   2. Run enterprise_org_inventory.sql read-only and decide the mappings below.
--   3. Fill the mapping tables/VALUES lists in this file (sections 1 and 2).
--   4. Execute this file with psql -v ON_ERROR_STOP=1 inside a reviewed window.
--   5. Re-run enterprise_org_inventory.sql and verify section 4 checks.
--
-- By default the mapping lists are empty, so this script is a safe no-op.
-- Confirmed operational decisions for this release:
--   * Historical tenant_id = 0 documents are intentionally left untouched
--     (section 1 stays empty).
--   * Historical SSO_* tenants are preserved as independent enterprise roots
--     by V224 and are NOT merged into another enterprise.
--   * BOLE's enterprise administrator username is confirmed as 'elvin'
--     (uncomment the section 2 mapping row if it still needs assignment).
--   * Exact duplicate shared default providers/routes are removed by section 3
--     keeping the lowest id and remapping dependent references.
--
-- Historical SSO_* tenants are preserved as enterprise roots by V224 and are NOT
-- auto-merged here. Any merge into an existing enterprise requires a separately
-- reviewed data-mapping plan.

\set ON_ERROR_STOP on

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Reassign historical tenant_id = 0 documents to confirmed tenants.
--    Add one VALUES row per document_id that was confirmed in the inventory.
--    Target tenants must be active enterprise or organization nodes.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE manual_document_tenant_map (
    document_id    BIGINT NOT NULL PRIMARY KEY,
    target_tenant_id BIGINT NOT NULL
) ON COMMIT DROP;

-- Operator: insert confirmed mappings here before running, for example:
-- INSERT INTO manual_document_tenant_map (document_id, target_tenant_id)
-- VALUES (101, 2), (102, 15);

WITH valid_document_map AS (
    SELECT m.document_id,
           m.target_tenant_id
    FROM manual_document_tenant_map m
    JOIN sys_tenant t
      ON t.id = m.target_tenant_id
     AND t.delete_flag = 0
     AND t.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION')
)
UPDATE agent_document d
SET tenant_id = v.target_tenant_id,
    updated_at = NOW()
FROM valid_document_map v
WHERE d.id = v.document_id
  AND d.tenant_id = 0
  AND d.delete_flag = 0;

-- ---------------------------------------------------------------------------
-- 2. Assign confirmed enterprise administrator holders.
--    Add one VALUES row per confirmed (enterprise code, username) pair.
--    Idempotently adds the tenant membership and ENTERPRISE_ADMIN role.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE manual_enterprise_admin_assignments (
    enterprise_code TEXT NOT NULL,
    admin_username  TEXT NOT NULL,
    PRIMARY KEY (enterprise_code, admin_username)
) ON COMMIT DROP;

-- Operator: insert confirmed assignments here before running, for example:
-- INSERT INTO manual_enterprise_admin_assignments (enterprise_code, admin_username)
-- VALUES ('BOLE', 'elvin');

DO $$
DECLARE
    rec RECORD;
    v_tenant_id BIGINT;
    v_role_id BIGINT;
    v_user_id BIGINT;
BEGIN
    FOR rec IN
        SELECT enterprise_code, admin_username
        FROM manual_enterprise_admin_assignments
    LOOP
        SELECT id INTO v_tenant_id
        FROM sys_tenant
        WHERE code = rec.enterprise_code
          AND tenant_kind = 'ENTERPRISE'
          AND delete_flag = 0
        LIMIT 1;
        IF v_tenant_id IS NULL THEN
            RAISE EXCEPTION 'Enterprise % not found', rec.enterprise_code;
        END IF;

        SELECT id INTO v_role_id
        FROM sys_role
        WHERE tenant_id = v_tenant_id
          AND code = 'ENTERPRISE_ADMIN'
        LIMIT 1;
        IF v_role_id IS NULL THEN
            RAISE EXCEPTION 'ENTERPRISE_ADMIN role missing for enterprise %',
                rec.enterprise_code;
        END IF;

        SELECT id INTO v_user_id
        FROM agent_user
        WHERE username = rec.admin_username
          AND delete_flag = 0
        LIMIT 1;
        IF v_user_id IS NULL THEN
            RAISE EXCEPTION 'User % not found', rec.admin_username;
        END IF;

        INSERT INTO sys_user_tenant
            (user_id, tenant_id, visibility, is_current, status, remark,
             delete_flag, created_by, updated_by, created_at, updated_at)
        SELECT v_user_id, v_tenant_id, 'TENANT_SUBTREE', FALSE, 'ACTIVE',
               'manual enterprise admin assignment', 0,
               'manual-migration', 'manual-migration', NOW(), NOW()
        WHERE NOT EXISTS (
            SELECT 1 FROM sys_user_tenant
            WHERE user_id = v_user_id
              AND tenant_id = v_tenant_id
              AND delete_flag = 0
        );

        INSERT INTO sys_user_role
            (user_id, role_id, tenant_id, status, created_by, updated_by,
             created_at, updated_at)
        SELECT v_user_id, v_role_id, v_tenant_id, 'ACTIVE',
               'manual-migration', 'manual-migration', NOW(), NOW()
        WHERE NOT EXISTS (
            SELECT 1 FROM sys_user_role
            WHERE user_id = v_user_id
              AND role_id = v_role_id
              AND COALESCE(tenant_id, 0) = v_tenant_id
        );
    END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Clean exact duplicate shared default providers and routes.
--    Only non-USER shared resources with identical keys are deduplicated;
--    the lowest id is kept, dependent references are remapped, and duplicates
--    are soft-deleted (delete_flag = 1). Personal USER resources are untouched.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    dup RECORD;
    v_keep_id BIGINT;
BEGIN
    -- Providers: exact duplicates of same tenant/scope/name/base_url/config/api_key.
    FOR dup IN
        SELECT p.id, p.tenant_id, p.owner_scope, p.name, p.base_url, p.config, p.api_key_id
        FROM agent_model_provider p
        WHERE p.delete_flag = 0
          AND p.owner_scope IN ('TENANT', 'ENTERPRISE', 'ORGANIZATION', 'PLATFORM')
        ORDER BY p.id
    LOOP
        SELECT p2.id INTO v_keep_id
        FROM agent_model_provider p2
        WHERE p2.delete_flag = 0
          AND p2.id < dup.id
          AND p2.tenant_id = dup.tenant_id
          AND p2.owner_scope = dup.owner_scope
          AND p2.name = dup.name
          AND COALESCE(p2.base_url, '') = COALESCE(dup.base_url, '')
          AND COALESCE(p2.config::text, '') = COALESCE(dup.config::text, '')
          AND COALESCE(p2.api_key_id, 0) = COALESCE(dup.api_key_id, 0)
        ORDER BY p2.id
        LIMIT 1;
        IF v_keep_id IS NOT NULL THEN
            UPDATE agent_model_route
            SET provider_id = v_keep_id
            WHERE provider_id = dup.id;
            UPDATE agent_api_key
            SET provider_id = v_keep_id
            WHERE provider_id = dup.id;
            UPDATE agent_model_provider
            SET delete_flag = 1,
                updated_at = NOW()
            WHERE id = dup.id;
        END IF;
    END LOOP;

    -- Routes: exact duplicates of same tenant/scope/provider/model/company/weight.
    FOR dup IN
        SELECT r.id, r.tenant_id, r.owner_scope, r.provider_id, r.model_name,
               r.company, r.weight
        FROM agent_model_route r
        WHERE r.delete_flag = 0
          AND r.owner_scope IN ('TENANT', 'ENTERPRISE', 'ORGANIZATION', 'PLATFORM')
        ORDER BY r.id
    LOOP
        SELECT r2.id INTO v_keep_id
        FROM agent_model_route r2
        WHERE r2.delete_flag = 0
          AND r2.id < dup.id
          AND r2.tenant_id = dup.tenant_id
          AND r2.owner_scope = dup.owner_scope
          AND r2.provider_id = dup.provider_id
          AND r2.model_name = dup.model_name
          AND COALESCE(r2.company, '') = COALESCE(dup.company, '')
          AND COALESCE(r2.weight, 0) = COALESCE(dup.weight, 0)
        ORDER BY r2.id
        LIMIT 1;
        IF v_keep_id IS NOT NULL THEN
            UPDATE agent_instance
            SET model_route_id = v_keep_id
            WHERE model_route_id = dup.id;
            UPDATE agent_model_route
            SET fallback_ids = (
                SELECT COALESCE(
                    jsonb_agg(to_jsonb(CASE WHEN elem::text = dup.id::text
                                            THEN v_keep_id ELSE elem::bigint END)),
                    '[]'::jsonb)
                FROM jsonb_array_elements_text(fallback_ids) AS elem
            )
            WHERE delete_flag = 0
              AND jsonb_typeof(fallback_ids) = 'array'
              AND fallback_ids::text LIKE '%' || dup.id::text || '%';
            UPDATE agent_model_route
            SET delete_flag = 1,
                is_default = FALSE,
                updated_at = NOW()
            WHERE id = dup.id;
        END IF;
    END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Post-run verification (inspect results before COMMIT in a reviewed session).
-- ---------------------------------------------------------------------------
SELECT COUNT(*) AS remaining_legacy_documents
FROM agent_document
WHERE tenant_id = 0
  AND delete_flag = 0;

SELECT t.id AS tenant_id, t.code AS tenant_code, r.code AS role_code,
       u.id AS user_id, u.username
FROM sys_user_role ur
JOIN agent_user u ON u.id = ur.user_id
JOIN sys_role r ON r.id = ur.role_id
JOIN sys_tenant t ON t.id = r.tenant_id
WHERE r.code = 'ENTERPRISE_ADMIN'
  AND t.code IN ('DEFAULT', 'BOLE', 'XIHONGSHI')
ORDER BY t.id, u.id;

-- Review the SELECT output above, then commit. Remove/replace COMMIT with ROLLBACK
-- if any mapped document or administrator assignment is incorrect.
COMMIT;
