-- ============================================================
-- Resource ownership upgrade: pre-migration audit (read-only)
--
-- Intended to run before V234/V235 against the V232/V233 schema (or
-- the pre-upgrade schema where noted). Every statement is a read-only
-- SELECT; the script does not write, lock, or modify data.
--
-- Usage (from a read-only session):
--   psql -v ON_ERROR_STOP=1 -f scripts/resource-ownership/audit.sql
--
-- Output sections are grouped by the leading "section" column.
-- ============================================================

-- ------------------------------------------------------------
-- 00. Database metadata
-- ------------------------------------------------------------
SELECT '00_meta' AS section,
       current_database() AS database_name,
       CURRENT_TIMESTAMP AS audited_at,
       current_setting('server_version') AS server_version;

-- ------------------------------------------------------------
-- 01. Tenant hierarchy
-- ------------------------------------------------------------
SELECT '01_tenant_hierarchy' AS section,
       t.id AS tenant_id,
       t.code,
       t.name,
       t.tenant_kind,
       t.root_enterprise_id,
       t.path,
       t.depth,
       t.status,
       t.delete_flag,
       (SELECT COUNT(*)
        FROM sys_user_tenant membership
        WHERE membership.tenant_id = t.id
          AND membership.delete_flag = 0) AS member_count,
       (SELECT COUNT(*)
        FROM agent_user u
        WHERE u.tenant_id = t.id
          AND u.delete_flag = 0) AS home_user_count
FROM sys_tenant t
ORDER BY t.id;

-- ------------------------------------------------------------
-- 02. User distribution by home tenant
-- ------------------------------------------------------------
SELECT '02_user_distribution' AS section,
       u.tenant_id,
       t.tenant_kind,
       t.root_enterprise_id,
       COUNT(*) AS total_users,
       COUNT(*) FILTER (WHERE u.status = 'ACTIVE') AS active_users,
       COUNT(*) FILTER (WHERE u.super_admin <> 'NO') AS super_admin_users
FROM agent_user u
LEFT JOIN sys_tenant t ON t.id = u.tenant_id
WHERE u.delete_flag = 0
GROUP BY u.tenant_id, t.tenant_kind, t.root_enterprise_id
ORDER BY u.tenant_id;

-- ------------------------------------------------------------
-- 03. User-tenant membership distribution
-- ------------------------------------------------------------
SELECT '03_user_tenant_memberships' AS section,
       ut.tenant_id,
       t.tenant_kind,
       t.root_enterprise_id,
       ut.visibility,
       ut.status,
       COUNT(*) AS membership_rows
FROM sys_user_tenant ut
LEFT JOIN sys_tenant t ON t.id = ut.tenant_id
WHERE ut.delete_flag = 0
GROUP BY ut.tenant_id, t.tenant_kind, t.root_enterprise_id, ut.visibility, ut.status
ORDER BY ut.tenant_id, ut.visibility, ut.status;

-- ------------------------------------------------------------
-- 04. Resource owner_scope distribution by tenant
-- Note: V233 adds agent_completions.owner_scope; pre-V233 corpora are
-- reported separately in section 10.
-- ------------------------------------------------------------
SELECT '04_owner_scope_distribution' AS section,
       resource_type,
       tenant_id,
       tenant_kind,
       owner_scope,
       COUNT(*) AS total_rows,
       COUNT(*) FILTER (WHERE is_active) AS active_rows
FROM (
    SELECT 'agent_model_provider' AS resource_type,
           r.tenant_id,
           t.tenant_kind,
           r.owner_scope,
           r.delete_flag = 0 AS is_active
    FROM agent_model_provider r
    LEFT JOIN sys_tenant t ON t.id = r.tenant_id
    UNION ALL
    SELECT 'agent_model_route',
           r.tenant_id,
           t.tenant_kind,
           r.owner_scope,
           r.delete_flag = 0
    FROM agent_model_route r
    LEFT JOIN sys_tenant t ON t.id = r.tenant_id
    UNION ALL
    SELECT 'agent_api_key',
           r.tenant_id,
           t.tenant_kind,
           r.owner_scope,
           r.delete_flag = 0
    FROM agent_api_key r
    LEFT JOIN sys_tenant t ON t.id = r.tenant_id
    UNION ALL
    SELECT 'agent_instance',
           r.tenant_id,
           t.tenant_kind,
           r.owner_scope,
           r.delete_flag = 0
    FROM agent_instance r
    LEFT JOIN sys_tenant t ON t.id = r.tenant_id
    UNION ALL
    SELECT 'biz_application',
           r.tenant_id,
           t.tenant_kind,
           r.owner_scope,
           r.delete_flag = FALSE
    FROM biz_application r
    LEFT JOIN sys_tenant t ON t.id = r.tenant_id
    UNION ALL
    SELECT 'pm_project',
           r.tenant_id,
           t.tenant_kind,
           r.owner_scope,
           r.delete_flag = FALSE
    FROM pm_project r
    LEFT JOIN sys_tenant t ON t.id = r.tenant_id
    UNION ALL
    SELECT 'agent_document',
           r.tenant_id,
           t.tenant_kind,
           r.owner_scope,
           r.delete_flag = 0
    FROM agent_document r
    LEFT JOIN sys_tenant t ON t.id = r.tenant_id
) distribution
GROUP BY resource_type, tenant_id, tenant_kind, owner_scope
ORDER BY resource_type, tenant_id, owner_scope;

-- ------------------------------------------------------------
-- 05. Local capability distribution by tenant and creator
-- ------------------------------------------------------------
SELECT '05_local_capability_distribution' AS section,
       resource_type,
       tenant_id,
       tenant_kind,
       created_by,
       COUNT(*) AS total_rows,
       COUNT(*) FILTER (WHERE delete_flag = 0) AS active_rows
FROM (
    SELECT 'capability_mcp' AS resource_type,
           c.tenant_id,
           t.tenant_kind,
           c.created_by,
           c.delete_flag
    FROM capability_mcp c
    LEFT JOIN sys_tenant t ON t.id = c.tenant_id
    UNION ALL
    SELECT 'capability_skill',
           c.tenant_id,
           t.tenant_kind,
           c.created_by,
           c.delete_flag
    FROM capability_skill c
    LEFT JOIN sys_tenant t ON t.id = c.tenant_id
    UNION ALL
    SELECT 'capability_cli',
           c.tenant_id,
           t.tenant_kind,
           c.created_by,
           c.delete_flag
    FROM capability_cli c
    LEFT JOIN sys_tenant t ON t.id = c.tenant_id
) distribution
GROUP BY resource_type, tenant_id, tenant_kind, created_by
ORDER BY resource_type, tenant_id, created_by;

-- ------------------------------------------------------------
-- 06. Hub scope distribution (MCP / Skill; CLI Hub is new in V232)
-- ------------------------------------------------------------
SELECT '06_hub_scope_distribution' AS section,
       hub_type,
       tenant_id,
       tenant_kind,
       root_enterprise_id,
       scope_kind,
       COUNT(*) AS total_rows,
       COUNT(*) FILTER (WHERE hubs.delete_flag = 0) AS active_rows
FROM (
    SELECT 'capability_mcp_hub' AS hub_type,
           h.tenant_id,
           h.scope_kind,
           h.delete_flag
    FROM capability_mcp_hub h
    UNION ALL
    SELECT 'capability_skill_hub',
           h.tenant_id,
           h.scope_kind,
           h.delete_flag
    FROM capability_skill_hub h
) hubs
LEFT JOIN sys_tenant t ON t.id = hubs.tenant_id
GROUP BY hub_type, tenant_id, t.tenant_kind, t.root_enterprise_id, scope_kind
ORDER BY hub_type, tenant_id, scope_kind;

-- ------------------------------------------------------------
-- 07. Hub follow / sync reference distribution (MCP / Skill)
-- ------------------------------------------------------------
SELECT '07_hub_follow_distribution' AS section,
       follow_type,
       tenant_id,
       COUNT(*) AS total_rows,
       COUNT(*) FILTER (WHERE delete_flag = 0) AS active_rows
FROM (
    SELECT 'capability_mcp_follow' AS follow_type, tenant_id, delete_flag
    FROM capability_mcp_follow
    UNION ALL
    SELECT 'capability_skill_follow', tenant_id, delete_flag
    FROM capability_skill_follow
) follows
GROUP BY follow_type, tenant_id
ORDER BY follow_type, tenant_id;

-- ------------------------------------------------------------
-- 08. Invalid or legacy owner_scope values
-- ------------------------------------------------------------
WITH scope_constants AS (
    SELECT ARRAY['PLATFORM', 'ENTERPRISE', 'ORGANIZATION', 'USER']::text[] AS allowed_scopes
),
scoped_rows AS (
    SELECT 'agent_model_provider' AS resource_type, owner_scope FROM agent_model_provider
    UNION ALL
    SELECT 'agent_model_route', owner_scope FROM agent_model_route
    UNION ALL
    SELECT 'agent_api_key', owner_scope FROM agent_api_key
    UNION ALL
    SELECT 'agent_instance', owner_scope FROM agent_instance
    UNION ALL
    SELECT 'biz_application', owner_scope FROM biz_application
    UNION ALL
    SELECT 'pm_project', owner_scope FROM pm_project
    UNION ALL
    SELECT 'agent_document', owner_scope FROM agent_document
)
SELECT '08_invalid_or_legacy_owner_scope' AS section,
       scoped_rows.resource_type,
       COALESCE(scoped_rows.owner_scope, '<null>') AS owner_scope,
       COUNT(*) AS row_count
FROM scoped_rows
CROSS JOIN scope_constants
WHERE scoped_rows.owner_scope IS NULL
   OR NOT (scoped_rows.owner_scope = ANY(scope_constants.allowed_scopes))
GROUP BY scoped_rows.resource_type, scoped_rows.owner_scope
ORDER BY scoped_rows.resource_type, scoped_rows.owner_scope;

-- ------------------------------------------------------------
-- 09. Model / instance scopes to converge (only USER / ENTERPRISE remain)
-- ------------------------------------------------------------
WITH preferred_scopes AS (
    SELECT ARRAY['USER', 'ENTERPRISE']::text[] AS scopes
),
scoped_rows AS (
    SELECT 'agent_model_provider' AS resource_type, owner_scope FROM agent_model_provider
    UNION ALL
    SELECT 'agent_model_route', owner_scope FROM agent_model_route
    UNION ALL
    SELECT 'agent_api_key', owner_scope FROM agent_api_key
    UNION ALL
    SELECT 'agent_instance', owner_scope FROM agent_instance
)
SELECT '09_model_instance_scope_convergence' AS section,
       scoped_rows.resource_type,
       scoped_rows.owner_scope,
       COUNT(*) AS row_count
FROM scoped_rows
CROSS JOIN preferred_scopes
WHERE scoped_rows.owner_scope IS NOT NULL
  AND NOT (scoped_rows.owner_scope = ANY(preferred_scopes.scopes))
GROUP BY scoped_rows.resource_type, scoped_rows.owner_scope
ORDER BY scoped_rows.resource_type, scoped_rows.owner_scope;

-- ------------------------------------------------------------
-- 10. Completions distribution (pre-V233 owner_scope does not exist yet)
-- ------------------------------------------------------------
SELECT '10_completions_distribution' AS section,
       c.tenant_id,
       t.tenant_kind,
       t.root_enterprise_id,
       c.status,
       c.delete_flag,
       COUNT(*) AS row_count,
       COUNT(*) FILTER (WHERE c.business_type IS NOT NULL
                          AND btrim(c.business_type) <> '') AS with_business_type,
       COUNT(*) FILTER (WHERE c.model_route_id IS NULL) AS without_model_route
FROM agent_completions c
LEFT JOIN sys_tenant t ON t.id = c.tenant_id
GROUP BY c.tenant_id, t.tenant_kind, t.root_enterprise_id, c.status, c.delete_flag
ORDER BY c.tenant_id, c.delete_flag, c.status;

-- ------------------------------------------------------------
-- 11. Legacy visibility vs owner_scope conflicts (Applications / Projects)
-- ------------------------------------------------------------
SELECT '11_visibility_scope_conflicts' AS section,
       resource_type,
       conflict_type,
       COUNT(*) AS row_count
FROM (
    SELECT 'biz_application' AS resource_type,
           CASE
               WHEN visibility_row.visibility = 'PRIVATE' THEN 'PRIVATE_with_scope_' || COALESCE(a.owner_scope, '<null>')
               WHEN visibility_row.visibility = 'TENANT' THEN 'TENANT_with_scope_' || COALESCE(a.owner_scope, '<null>')
               ELSE 'UNKNOWN_visibility_' || COALESCE(visibility_row.visibility, '<null>')
           END AS conflict_type
    FROM biz_application a
    CROSS JOIN LATERAL (
        SELECT CASE
                   WHEN to_jsonb(a) ? 'visibility'
                   THEN to_jsonb(a)->>'visibility'
               END AS visibility
    ) visibility_row
    WHERE a.delete_flag = FALSE
      AND visibility_row.visibility IS NOT NULL
      AND NOT (
          (visibility_row.visibility = 'PRIVATE' AND a.owner_scope = 'USER')
          OR (visibility_row.visibility = 'TENANT'
              AND a.owner_scope IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION'))
      )
    UNION ALL
    SELECT 'pm_project',
           CASE
               WHEN visibility_row.visibility = 'PRIVATE' THEN 'PRIVATE_with_scope_' || COALESCE(p.owner_scope, '<null>')
               WHEN visibility_row.visibility = 'TENANT' THEN 'TENANT_with_scope_' || COALESCE(p.owner_scope, '<null>')
               ELSE 'UNKNOWN_visibility_' || COALESCE(visibility_row.visibility, '<null>')
           END
    FROM pm_project p
    CROSS JOIN LATERAL (
        SELECT CASE
                   WHEN to_jsonb(p) ? 'visibility'
                   THEN to_jsonb(p)->>'visibility'
               END AS visibility
    ) visibility_row
    WHERE p.delete_flag = FALSE
      AND visibility_row.visibility IS NOT NULL
      AND NOT (
          (visibility_row.visibility = 'PRIVATE' AND p.owner_scope = 'USER')
          OR (visibility_row.visibility = 'TENANT'
              AND p.owner_scope IN ('ENTERPRISE', 'ORGANIZATION'))
      )
) conflicts
GROUP BY resource_type, conflict_type
ORDER BY resource_type, conflict_type;

-- ------------------------------------------------------------
-- 12. System application scope review
-- ------------------------------------------------------------
SELECT '12_system_application_scope_review' AS section,
       COALESCE(a.owner_scope, '<null>') AS owner_scope,
       COUNT(*) AS row_count,
       MIN(a.id) AS min_id,
       MAX(a.id) AS max_id
FROM biz_application a
WHERE a.delete_flag = FALSE
  AND (a.tenant_id IS NULL OR a.tenant_id = 0)
GROUP BY a.owner_scope
ORDER BY a.owner_scope;

-- ------------------------------------------------------------
-- 13. Hub scope convergence candidates (MCP / Skill)
-- ------------------------------------------------------------
SELECT '13_hub_scope_convergence_candidates' AS section,
       hub_type,
       scope_kind,
       tenant_id,
       tenant_kind,
       root_enterprise_id,
       COUNT(*) AS row_count,
       MIN(hubs.id) AS min_id,
       MAX(hubs.id) AS max_id
FROM (
    SELECT 'capability_mcp_hub' AS hub_type,
           h.id,
           h.tenant_id,
           h.scope_kind,
           h.delete_flag
    FROM capability_mcp_hub h
    UNION ALL
    SELECT 'capability_skill_hub',
           h.id,
           h.tenant_id,
           h.scope_kind,
           h.delete_flag
    FROM capability_skill_hub h
) hubs
LEFT JOIN sys_tenant t ON t.id = hubs.tenant_id
WHERE hubs.delete_flag = 0
  AND (
      hubs.scope_kind NOT IN ('PLATFORM', 'ENTERPRISE')
      OR (hubs.scope_kind = 'ENTERPRISE' AND (t.tenant_kind IS NULL OR t.tenant_kind <> 'ENTERPRISE'))
      OR (hubs.scope_kind = 'PLATFORM' AND (t.tenant_kind IS NULL OR t.tenant_kind <> 'PLATFORM'))
  )
GROUP BY hub_type, scope_kind, tenant_id, t.tenant_kind, t.root_enterprise_id
ORDER BY hub_type, tenant_id, scope_kind;

-- ------------------------------------------------------------
-- 14. Created_by anomaly summary across resource tables
-- ------------------------------------------------------------
WITH resource_created_by AS (
    SELECT 'agent_model_provider' AS table_name, id, tenant_id, created_by FROM agent_model_provider
    UNION ALL
    SELECT 'agent_model_route', id, tenant_id, created_by FROM agent_model_route
    UNION ALL
    SELECT 'agent_api_key', id, tenant_id, created_by FROM agent_api_key
    UNION ALL
    SELECT 'agent_instance', id, tenant_id, created_by FROM agent_instance
    UNION ALL
    SELECT 'agent_completions', id, tenant_id, created_by FROM agent_completions
    UNION ALL
    SELECT 'agent_completions_prompt', id, tenant_id, created_by FROM agent_completions_prompt
    UNION ALL
    SELECT 'capability_mcp', id, tenant_id, created_by FROM capability_mcp
    UNION ALL
    SELECT 'capability_skill', id, tenant_id, created_by FROM capability_skill
    UNION ALL
    SELECT 'capability_cli', id, tenant_id, created_by FROM capability_cli
    UNION ALL
    SELECT 'capability_mcp_hub', id, tenant_id, created_by FROM capability_mcp_hub
    UNION ALL
    SELECT 'capability_skill_hub', id, tenant_id, created_by FROM capability_skill_hub
    UNION ALL
    SELECT 'biz_application', id, tenant_id, created_by FROM biz_application
    UNION ALL
    SELECT 'pm_project', id, tenant_id, created_by FROM pm_project
    UNION ALL
    SELECT 'agent_document', id, tenant_id, created_by FROM agent_document
)
SELECT '14_created_by_anomaly_summary' AS section,
       table_name,
       COUNT(*) AS total_rows,
       COUNT(*) FILTER (WHERE created_by IS NULL OR btrim(created_by) = '') AS blank_created_by,
       COUNT(*) FILTER (WHERE created_by = 'system') AS system_created_by,
       COUNT(*) FILTER (
           WHERE created_by IS NOT NULL
             AND btrim(created_by) <> ''
             AND created_by <> 'system'
             AND NOT EXISTS (
                 SELECT 1 FROM agent_user u WHERE u.username = r.created_by
             )
       ) AS unknown_user_created_by,
       COUNT(*) FILTER (
           WHERE created_by IS NOT NULL
             AND btrim(created_by) <> ''
             AND created_by <> 'system'
             AND EXISTS (
                 SELECT 1 FROM agent_user u
                 WHERE u.username = r.created_by AND u.delete_flag <> 0
             )
             AND NOT EXISTS (
                 SELECT 1 FROM agent_user u
                 WHERE u.username = r.created_by AND u.delete_flag = 0
             )
       ) AS deleted_user_created_by
FROM resource_created_by r
GROUP BY table_name
ORDER BY table_name;

-- ------------------------------------------------------------
-- 15. Created_by anomaly detail (sample up to 200 rows)
-- ------------------------------------------------------------
WITH resource_created_by AS (
    SELECT 'agent_model_provider' AS table_name, id, tenant_id, created_by FROM agent_model_provider
    UNION ALL
    SELECT 'agent_model_route', id, tenant_id, created_by FROM agent_model_route
    UNION ALL
    SELECT 'agent_api_key', id, tenant_id, created_by FROM agent_api_key
    UNION ALL
    SELECT 'agent_instance', id, tenant_id, created_by FROM agent_instance
    UNION ALL
    SELECT 'agent_completions', id, tenant_id, created_by FROM agent_completions
    UNION ALL
    SELECT 'agent_completions_prompt', id, tenant_id, created_by FROM agent_completions_prompt
    UNION ALL
    SELECT 'capability_mcp', id, tenant_id, created_by FROM capability_mcp
    UNION ALL
    SELECT 'capability_skill', id, tenant_id, created_by FROM capability_skill
    UNION ALL
    SELECT 'capability_cli', id, tenant_id, created_by FROM capability_cli
    UNION ALL
    SELECT 'capability_mcp_hub', id, tenant_id, created_by FROM capability_mcp_hub
    UNION ALL
    SELECT 'capability_skill_hub', id, tenant_id, created_by FROM capability_skill_hub
    UNION ALL
    SELECT 'biz_application', id, tenant_id, created_by FROM biz_application
    UNION ALL
    SELECT 'pm_project', id, tenant_id, created_by FROM pm_project
    UNION ALL
    SELECT 'agent_document', id, tenant_id, created_by FROM agent_document
),
classified AS (
    SELECT r.table_name,
           r.id,
           r.tenant_id,
           r.created_by,
           CASE
               WHEN r.created_by IS NULL OR btrim(r.created_by) = '' THEN 'BLANK'
               WHEN r.created_by = 'system' THEN 'SYSTEM'
               WHEN NOT EXISTS (
                   SELECT 1 FROM agent_user u WHERE u.username = r.created_by
               ) THEN 'UNKNOWN_USER'
               WHEN EXISTS (
                   SELECT 1 FROM agent_user u
                   WHERE u.username = r.created_by AND u.delete_flag <> 0
               ) THEN 'DELETED_USER'
               ELSE 'OK'
           END AS issue
    FROM resource_created_by r
)
SELECT '15_created_by_anomaly_detail' AS section,
       table_name,
       id,
       tenant_id,
       created_by,
       issue
FROM classified
WHERE issue <> 'OK'
ORDER BY issue, table_name, id
LIMIT 200;

-- ------------------------------------------------------------
-- 16. Created_by tenant membership review
-- Rows whose creator has no active membership in the resource tenant
-- (system and unknown users excluded).
-- ------------------------------------------------------------
WITH resource_created_by AS (
    SELECT 'agent_model_provider' AS table_name, id, tenant_id, created_by FROM agent_model_provider
    UNION ALL
    SELECT 'agent_model_route', id, tenant_id, created_by FROM agent_model_route
    UNION ALL
    SELECT 'agent_api_key', id, tenant_id, created_by FROM agent_api_key
    UNION ALL
    SELECT 'agent_instance', id, tenant_id, created_by FROM agent_instance
    UNION ALL
    SELECT 'agent_completions', id, tenant_id, created_by FROM agent_completions
    UNION ALL
    SELECT 'capability_mcp', id, tenant_id, created_by FROM capability_mcp
    UNION ALL
    SELECT 'capability_skill', id, tenant_id, created_by FROM capability_skill
    UNION ALL
    SELECT 'capability_cli', id, tenant_id, created_by FROM capability_cli
    UNION ALL
    SELECT 'biz_application', id, tenant_id, created_by FROM biz_application
    UNION ALL
    SELECT 'pm_project', id, tenant_id, created_by FROM pm_project
    UNION ALL
    SELECT 'agent_document', id, tenant_id, created_by FROM agent_document
)
SELECT '16_created_by_tenant_membership_review' AS section,
       r.table_name,
       COUNT(*) AS row_count,
       MIN(r.id) AS min_id,
       MAX(r.id) AS max_id
FROM resource_created_by r
JOIN agent_user u
  ON u.username = r.created_by
 AND u.delete_flag = 0
WHERE r.created_by IS NOT NULL
  AND btrim(r.created_by) <> ''
  AND r.created_by <> 'system'
  AND r.tenant_id IS NOT NULL
  AND r.tenant_id <> 0
  AND u.tenant_id <> r.tenant_id
  AND NOT EXISTS (
      SELECT 1
      FROM sys_user_tenant membership
      WHERE membership.user_id = u.id
        AND membership.tenant_id = r.tenant_id
        AND membership.delete_flag = 0
  )
GROUP BY r.table_name
ORDER BY r.table_name;

-- ------------------------------------------------------------
-- 17. Duplicate provider names (active)
-- Non-USER scopes ignore creator; USER scope groups by creator.
-- ------------------------------------------------------------
SELECT '17_duplicate_provider_names' AS section,
       tenant_id,
       owner_scope,
       CASE WHEN owner_scope = 'USER' THEN created_by ELSE '*' END AS scope_owner,
       name,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY id) AS ids
FROM agent_model_provider
WHERE delete_flag = 0
GROUP BY tenant_id,
         owner_scope,
         CASE WHEN owner_scope = 'USER' THEN created_by ELSE '*' END,
         name
HAVING COUNT(*) > 1
ORDER BY tenant_id, owner_scope, name;

-- ------------------------------------------------------------
-- 18. Duplicate default routes (active)
-- ------------------------------------------------------------
SELECT '18_duplicate_default_routes' AS section,
       tenant_id,
       owner_scope,
       CASE WHEN owner_scope = 'USER' THEN COALESCE(created_by, '<null>') ELSE '*' END AS scope_owner,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY id) AS ids
FROM agent_model_route
WHERE delete_flag = 0
  AND is_default = TRUE
GROUP BY tenant_id,
         owner_scope,
         CASE WHEN owner_scope = 'USER' THEN COALESCE(created_by, '<null>') ELSE '*' END
HAVING COUNT(*) > 1
ORDER BY tenant_id, owner_scope;

-- ------------------------------------------------------------
-- 19. Duplicate router instances (active)
-- ------------------------------------------------------------
SELECT '19_duplicate_router_instances' AS section,
       tenant_id,
       instance_role,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY id) AS ids
FROM agent_instance
WHERE delete_flag = 0
  AND instance_role IN ('GROUP_ROUTER', 'PROJECT_ROUTER')
GROUP BY tenant_id, instance_role
HAVING COUNT(*) > 1
ORDER BY tenant_id, instance_role;

-- ------------------------------------------------------------
-- 20. Duplicate Completions per enterprise root and business_type (active)
-- ------------------------------------------------------------
SELECT '20_duplicate_completions_business_type' AS section,
       COALESCE(t.root_enterprise_id, c.tenant_id) AS enterprise_root_id,
       c.business_type,
       COUNT(*) AS row_count,
       COUNT(*) FILTER (
           WHERE c.tenant_id = COALESCE(t.root_enterprise_id, c.tenant_id)
       ) AS root_tenant_rows,
       string_agg(c.id::text || '@' || c.tenant_id::text, ',' ORDER BY c.id) AS id_at_tenant
FROM agent_completions c
LEFT JOIN sys_tenant t ON t.id = c.tenant_id
WHERE c.delete_flag = 0
  AND c.business_type IS NOT NULL
  AND btrim(c.business_type) <> ''
GROUP BY COALESCE(t.root_enterprise_id, c.tenant_id), c.business_type
HAVING COUNT(*) > 1
ORDER BY enterprise_root_id, c.business_type;

-- ------------------------------------------------------------
-- 21. Active Completions with empty business_type
-- ------------------------------------------------------------
SELECT '21_completions_missing_business_type' AS section,
       c.tenant_id,
       COUNT(*) AS row_count,
       string_agg(c.id::text, ',' ORDER BY c.id) AS ids
FROM agent_completions c
WHERE c.delete_flag = 0
  AND (c.business_type IS NULL OR btrim(c.business_type) = '')
GROUP BY c.tenant_id
ORDER BY c.tenant_id;

-- ------------------------------------------------------------
-- 22. Duplicate local capability names per tenant and creator (active)
-- ------------------------------------------------------------
SELECT '22_duplicate_local_capability_names' AS section,
       resource_type,
       tenant_id,
       created_by,
       name,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY id) AS ids
FROM (
    SELECT 'capability_mcp' AS resource_type, id, tenant_id, created_by, name
    FROM capability_mcp
    WHERE delete_flag = 0
    UNION ALL
    SELECT 'capability_skill', id, tenant_id, created_by, name
    FROM capability_skill
    WHERE delete_flag = 0
    UNION ALL
    SELECT 'capability_cli', id, tenant_id, created_by, name
    FROM capability_cli
    WHERE delete_flag = 0
) capabilities
GROUP BY resource_type, tenant_id, created_by, name
HAVING COUNT(*) > 1
ORDER BY resource_type, tenant_id, created_by, name;

-- ------------------------------------------------------------
-- 23. Duplicate Hub names per tenant and scope (active)
-- ------------------------------------------------------------
SELECT '23_duplicate_hub_names' AS section,
       hub_type,
       tenant_id,
       scope_kind,
       name,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY id) AS ids
FROM (
    SELECT 'capability_mcp_hub' AS hub_type, id, tenant_id, scope_kind, name
    FROM capability_mcp_hub
    WHERE delete_flag = 0
    UNION ALL
    SELECT 'capability_skill_hub', id, tenant_id, scope_kind, name
    FROM capability_skill_hub
    WHERE delete_flag = 0
) hubs
GROUP BY hub_type, tenant_id, scope_kind, name
HAVING COUNT(*) > 1
ORDER BY hub_type, tenant_id, scope_kind, name;

-- ------------------------------------------------------------
-- 24. Duplicate application keys (active)
-- ------------------------------------------------------------
SELECT '24_duplicate_application_keys' AS section,
       app_key,
       COUNT(*) AS row_count,
       COUNT(DISTINCT COALESCE(tenant_id, 0)) AS tenant_count,
       string_agg(id::text || '@' || COALESCE(tenant_id, 0)::text, ',' ORDER BY id) AS ids
FROM biz_application
WHERE delete_flag = FALSE
GROUP BY app_key
HAVING COUNT(*) > 1
ORDER BY app_key;

-- ------------------------------------------------------------
-- 25. Duplicate application name keys per tenant (active)
-- ------------------------------------------------------------
SELECT '25_duplicate_application_name_keys' AS section,
       tenant_id,
       name_key,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY id) AS ids
FROM biz_application
WHERE delete_flag = FALSE
  AND name_key IS NOT NULL
GROUP BY tenant_id, name_key
HAVING COUNT(*) > 1
ORDER BY tenant_id, name_key;

-- ------------------------------------------------------------
-- 26. Duplicate project names per tenant (active)
-- ------------------------------------------------------------
SELECT '26_duplicate_project_names' AS section,
       tenant_id,
       name,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY id) AS ids
FROM pm_project
WHERE delete_flag = FALSE
GROUP BY tenant_id, name
HAVING COUNT(*) > 1
ORDER BY tenant_id, name;

-- ------------------------------------------------------------
-- 27. Ownership consistency conflicts
-- ------------------------------------------------------------
SELECT '27_ownership_conflicts' AS section,
       conflict_type,
       COUNT(*) AS row_count
FROM (
    SELECT 'route_provider_scope_mismatch' AS conflict_type
    FROM agent_model_route r
    JOIN agent_model_provider p ON p.id = r.provider_id
    WHERE r.delete_flag = 0
      AND p.delete_flag = 0
      AND r.owner_scope <> p.owner_scope
    UNION ALL
    SELECT 'route_provider_tenant_mismatch'
    FROM agent_model_route r
    JOIN agent_model_provider p ON p.id = r.provider_id
    WHERE r.delete_flag = 0
      AND p.delete_flag = 0
      AND r.tenant_id <> p.tenant_id
    UNION ALL
    SELECT 'api_key_provider_scope_mismatch'
    FROM agent_api_key k
    JOIN agent_model_provider p ON p.id = k.provider_id
    WHERE k.delete_flag = 0
      AND p.delete_flag = 0
      AND k.owner_scope <> p.owner_scope
    UNION ALL
    SELECT 'api_key_provider_tenant_mismatch'
    FROM agent_api_key k
    JOIN agent_model_provider p ON p.id = k.provider_id
    WHERE k.delete_flag = 0
      AND p.delete_flag = 0
      AND k.tenant_id <> p.tenant_id
    UNION ALL
    SELECT 'instance_route_scope_mismatch'
    FROM agent_instance i
    JOIN agent_model_route r ON r.id = i.model_route_id
    WHERE i.delete_flag = 0
      AND r.delete_flag = 0
      AND i.owner_scope <> r.owner_scope
    UNION ALL
    SELECT 'instance_route_tenant_mismatch'
    FROM agent_instance i
    JOIN agent_model_route r ON r.id = i.model_route_id
    WHERE i.delete_flag = 0
      AND r.delete_flag = 0
      AND i.tenant_id <> r.tenant_id
    UNION ALL
    SELECT 'completions_route_not_enterprise'
    FROM agent_completions c
    JOIN agent_model_route r ON r.id = c.model_route_id
    WHERE c.delete_flag = 0
      AND r.delete_flag = 0
      AND r.owner_scope <> 'ENTERPRISE'
    UNION ALL
    SELECT 'completions_route_tenant_mismatch'
    FROM agent_completions c
    JOIN agent_model_route r ON r.id = c.model_route_id
    LEFT JOIN sys_tenant t ON t.id = c.tenant_id
    WHERE c.delete_flag = 0
      AND r.delete_flag = 0
      AND r.tenant_id <> COALESCE(t.root_enterprise_id, c.tenant_id)
    UNION ALL
    SELECT 'app_instance_shared_app_personal_instance'
    FROM biz_application_instance bi
    JOIN biz_application a ON a.id = bi.application_id
    JOIN agent_instance i ON i.id = bi.instance_id
    WHERE bi.delete_flag = FALSE
      AND a.delete_flag = FALSE
      AND i.delete_flag = 0
      AND a.owner_scope <> 'USER'
      AND i.owner_scope = 'USER'
    UNION ALL
    SELECT 'app_instance_personal_app_other_personal_instance'
    FROM biz_application_instance bi
    JOIN biz_application a ON a.id = bi.application_id
    JOIN agent_instance i ON i.id = bi.instance_id
    WHERE bi.delete_flag = FALSE
      AND a.delete_flag = FALSE
      AND i.delete_flag = 0
      AND a.owner_scope = 'USER'
      AND i.owner_scope = 'USER'
      AND COALESCE(
              a.owner_user_id,
              (SELECT u.id FROM agent_user u WHERE u.username = a.created_by LIMIT 1)
          ) IS DISTINCT FROM
          (SELECT u.id FROM agent_user u WHERE u.username = i.created_by LIMIT 1)
    UNION ALL
    SELECT 'app_instance_shared_scope_mismatch'
    FROM biz_application_instance bi
    JOIN biz_application a ON a.id = bi.application_id
    JOIN agent_instance i ON i.id = bi.instance_id
    WHERE bi.delete_flag = FALSE
      AND a.delete_flag = FALSE
      AND i.delete_flag = 0
      AND a.owner_scope <> 'USER'
      AND i.owner_scope <> 'USER'
      AND a.owner_scope <> i.owner_scope
      AND NOT (a.owner_scope = 'ORGANIZATION' AND i.owner_scope = 'ENTERPRISE')
    UNION ALL
    SELECT 'app_instance_owner_scope_drift'
    FROM biz_application_instance bi
    JOIN biz_application a ON a.id = bi.application_id
    WHERE bi.delete_flag = FALSE
      AND a.delete_flag = FALSE
      AND bi.owner_scope IS DISTINCT FROM a.owner_scope
    UNION ALL
    SELECT 'app_instance_tenant_drift'
    FROM biz_application_instance bi
    JOIN biz_application a ON a.id = bi.application_id
    WHERE bi.delete_flag = FALSE
      AND a.delete_flag = FALSE
      AND bi.tenant_id IS DISTINCT FROM a.tenant_id
    UNION ALL
    SELECT 'capability_binding_tenant_mismatch'
    FROM agent_instance_capability c
    JOIN LATERAL (
        SELECT CASE lower(c.capability_type)
                   WHEN 'mcp' THEN (SELECT x.tenant_id FROM capability_mcp x WHERE x.id = c.capability_id)
                   WHEN 'skill' THEN (SELECT x.tenant_id FROM capability_skill x WHERE x.id = c.capability_id)
                   WHEN 'cli' THEN (SELECT x.tenant_id FROM capability_cli x WHERE x.id = c.capability_id)
                   WHEN 'mcp_hub' THEN (SELECT x.tenant_id FROM capability_mcp_hub x WHERE x.id = c.capability_id)
                   WHEN 'skill_hub' THEN (SELECT x.tenant_id FROM capability_skill_hub x WHERE x.id = c.capability_id)
               END AS target_tenant_id
    ) target ON TRUE
    WHERE c.delete_flag = 0
      AND target.target_tenant_id IS NOT NULL
      AND target.target_tenant_id <> c.tenant_id
) conflicts
GROUP BY conflict_type
ORDER BY conflict_type;

-- ------------------------------------------------------------
-- 28. Reference checks: instances and sessions
-- Counts active children pointing to a missing or logically deleted parent.
-- ------------------------------------------------------------
SELECT '28_reference_instance_session' AS section,
       reference_name,
       dangling_count
FROM (
    SELECT 'agent_session.agent_instance_id -> agent_instance' AS reference_name,
           COUNT(*) AS dangling_count
    FROM agent_session child
    LEFT JOIN agent_instance parent ON parent.id = child.agent_instance_id
    WHERE child.delete_flag = 0
      AND child.agent_instance_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_task.instance_id -> agent_instance',
           COUNT(*)
    FROM agent_task child
    LEFT JOIN agent_instance parent ON parent.id = child.instance_id
    WHERE child.delete_flag = 0
      AND child.instance_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_task_automation.instance_id -> agent_instance',
           COUNT(*)
    FROM agent_task_automation child
    LEFT JOIN agent_instance parent ON parent.id = child.instance_id
    WHERE child.delete_flag = 0
      AND child.instance_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'biz_application_instance.instance_id -> agent_instance',
           COUNT(*)
    FROM biz_application_instance child
    LEFT JOIN agent_instance parent ON parent.id = child.instance_id
    WHERE child.delete_flag = FALSE
      AND child.instance_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'biz_application_instance.template_instance_id -> agent_instance',
           COUNT(*)
    FROM biz_application_instance child
    LEFT JOIN agent_instance parent ON parent.id = child.template_instance_id
    WHERE child.delete_flag = FALSE
      AND child.template_instance_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'sys_tenant.current_instance_id -> agent_instance',
           COUNT(*)
    FROM sys_tenant child
    LEFT JOIN agent_instance parent ON parent.id = child.current_instance_id
    WHERE child.delete_flag = 0
      AND child.current_instance_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_document.instance_id -> agent_instance',
           COUNT(*)
    FROM agent_document child
    LEFT JOIN agent_instance parent ON parent.id = child.instance_id
    WHERE child.delete_flag = 0
      AND child.instance_id IS NOT NULL
      AND child.instance_id <> 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_document_folder.instance_id -> agent_instance',
           COUNT(*)
    FROM agent_document_folder child
    LEFT JOIN agent_instance parent ON parent.id = child.instance_id
    WHERE child.delete_flag = FALSE
      AND child.instance_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_super_agent.router/worker_instance_id -> agent_instance',
           COUNT(*)
    FROM agent_super_agent child
    LEFT JOIN agent_instance router_parent ON router_parent.id = child.router_instance_id
    LEFT JOIN agent_instance worker_parent ON worker_parent.id = child.worker_instance_id
    WHERE child.delete_flag = FALSE
      AND (
          (child.router_instance_id IS NOT NULL
              AND (router_parent.id IS NULL OR router_parent.delete_flag <> 0))
          OR (child.worker_instance_id IS NOT NULL
              AND (worker_parent.id IS NULL OR worker_parent.delete_flag <> 0))
      )
    UNION ALL
    SELECT 'agent_instance_capability.instance_id -> agent_instance',
           COUNT(*)
    FROM agent_instance_capability child
    LEFT JOIN agent_instance parent ON parent.id = child.instance_id
    WHERE child.delete_flag = 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_run.session_id -> agent_session',
           COUNT(*)
    FROM agent_run child
    LEFT JOIN agent_session parent ON parent.id = child.session_id
    WHERE child.delete_flag = 0
      AND child.session_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_task.session_id -> agent_session',
           COUNT(*)
    FROM agent_task child
    LEFT JOIN agent_session parent ON parent.id = child.session_id
    WHERE child.delete_flag = 0
      AND child.session_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_task.run_id -> agent_run',
           COUNT(*)
    FROM agent_task child
    LEFT JOIN agent_run parent ON parent.id = child.run_id
    WHERE child.delete_flag = 0
      AND child.run_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_task_automation.session_id -> agent_session',
           COUNT(*)
    FROM agent_task_automation child
    LEFT JOIN agent_session parent ON parent.id = child.session_id
    WHERE child.delete_flag = 0
      AND child.session_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
) checks
ORDER BY reference_name;

-- ------------------------------------------------------------
-- 29. Reference checks: model routes, providers, API keys, Completions
-- ------------------------------------------------------------
SELECT '29_reference_model_completions' AS section,
       reference_name,
       dangling_count
FROM (
    SELECT 'agent_instance.model_route_id -> agent_model_route' AS reference_name,
           COUNT(*) AS dangling_count
    FROM agent_instance child
    LEFT JOIN agent_model_route parent ON parent.id = child.model_route_id
    WHERE child.delete_flag = 0
      AND child.model_route_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_completions.model_route_id -> agent_model_route',
           COUNT(*)
    FROM agent_completions child
    LEFT JOIN agent_model_route parent ON parent.id = child.model_route_id
    WHERE child.delete_flag = 0
      AND child.model_route_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_run.model_route_id -> agent_model_route',
           COUNT(*)
    FROM agent_run child
    LEFT JOIN agent_model_route parent ON parent.id = child.model_route_id
    WHERE child.delete_flag = 0
      AND child.model_route_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_session.summary_model_route_id -> agent_model_route',
           COUNT(*)
    FROM agent_session child
    LEFT JOIN agent_model_route parent ON parent.id = child.summary_model_route_id
    WHERE child.delete_flag = 0
      AND child.summary_model_route_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_input_message.model_route_id -> agent_model_route',
           COUNT(*)
    FROM agent_input_message child
    LEFT JOIN agent_model_route parent ON parent.id = child.model_route_id
    WHERE child.delete_flag = FALSE
      AND child.model_route_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_model_route.provider_id -> agent_model_provider',
           COUNT(*)
    FROM agent_model_route child
    LEFT JOIN agent_model_provider parent ON parent.id = child.provider_id
    WHERE child.delete_flag = 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_model_provider.api_key_id -> agent_api_key',
           COUNT(*)
    FROM agent_model_provider child
    LEFT JOIN agent_api_key parent ON parent.id = child.api_key_id
    WHERE child.delete_flag = 0
      AND child.api_key_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_api_key.provider_id -> agent_model_provider',
           COUNT(*)
    FROM agent_api_key child
    LEFT JOIN agent_model_provider parent ON parent.id = child.provider_id
    WHERE child.delete_flag = 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_completions_prompt.completions_id -> agent_completions',
           COUNT(*)
    FROM agent_completions_prompt child
    LEFT JOIN agent_completions parent ON parent.id = child.completions_id
    WHERE child.delete_flag = 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_completions_call.completions_id -> agent_completions',
           COUNT(*)
    FROM agent_completions_call child
    LEFT JOIN agent_completions parent ON parent.id = child.completions_id
    WHERE child.delete_flag = 0
      AND child.completions_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
) checks
ORDER BY reference_name;

-- ------------------------------------------------------------
-- 30. Reference checks: applications and projects
-- ------------------------------------------------------------
SELECT '30_reference_application_project' AS section,
       reference_name,
       dangling_count
FROM (
    SELECT 'biz_application_scene.application_id -> biz_application' AS reference_name,
           COUNT(*) AS dangling_count
    FROM biz_application_scene child
    LEFT JOIN biz_application parent ON parent.id = child.application_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'biz_application_instance.application_id -> biz_application',
           COUNT(*)
    FROM biz_application_instance child
    LEFT JOIN biz_application parent ON parent.id = child.application_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'biz_application_instance.scene_id -> biz_application_scene',
           COUNT(*)
    FROM biz_application_instance child
    LEFT JOIN biz_application_scene parent ON parent.id = child.scene_id
    WHERE child.delete_flag = FALSE
      AND child.scene_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'biz_application_member.application_id -> biz_application',
           COUNT(*)
    FROM biz_application_member child
    LEFT JOIN biz_application parent ON parent.id = child.application_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'biz_application_member.user_id -> agent_user',
           COUNT(*)
    FROM biz_application_member child
    LEFT JOIN agent_user parent ON parent.id = child.user_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'biz_application_grant.application_id -> biz_application',
           COUNT(*)
    FROM biz_application_grant child
    LEFT JOIN biz_application parent ON parent.id = child.application_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'biz_application_grant.scene_id -> biz_application_scene',
           COUNT(*)
    FROM biz_application_grant child
    LEFT JOIN biz_application_scene parent ON parent.id = child.scene_id
    WHERE child.delete_flag = FALSE
      AND child.scene_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'biz_application_grant.grantee_user_id -> agent_user',
           COUNT(*)
    FROM biz_application_grant child
    LEFT JOIN agent_user parent ON parent.id = child.grantee_user_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'biz_application_run.application_id -> biz_application',
           COUNT(*)
    FROM biz_application_run child
    LEFT JOIN biz_application parent ON parent.id = child.application_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'biz_application_run.scene_id -> biz_application_scene',
           COUNT(*)
    FROM biz_application_run child
    LEFT JOIN biz_application_scene parent ON parent.id = child.scene_id
    WHERE child.delete_flag = FALSE
      AND child.scene_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'pm_project_assistant_config.project_id -> pm_project',
           COUNT(*)
    FROM pm_project_assistant_config child
    LEFT JOIN pm_project parent ON parent.id = child.project_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'pm_project_member.project_id -> pm_project',
           COUNT(*)
    FROM pm_project_member child
    LEFT JOIN pm_project parent ON parent.id = child.project_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'pm_project_member.user_id -> agent_user',
           COUNT(*)
    FROM pm_project_member child
    LEFT JOIN agent_user parent ON parent.id = child.user_id
    WHERE child.delete_flag = FALSE
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
) checks
ORDER BY reference_name;

-- ------------------------------------------------------------
-- 31. Reference checks: capabilities, bindings, Hub references
-- CLI Hub references are verified by verify.sql after V232.
-- ------------------------------------------------------------
SELECT '31_reference_capability_hub' AS section,
       reference_name,
       dangling_count
FROM (
    SELECT 'agent_instance_capability.capability_id -> capability target' AS reference_name,
           COUNT(*) AS dangling_count
    FROM agent_instance_capability child
    WHERE child.delete_flag = 0
      AND (
          (lower(child.capability_type) = 'mcp'
              AND NOT EXISTS (
                  SELECT 1 FROM capability_mcp target
                  WHERE target.id = child.capability_id AND target.delete_flag = 0
              ))
          OR (lower(child.capability_type) = 'skill'
              AND NOT EXISTS (
                  SELECT 1 FROM capability_skill target
                  WHERE target.id = child.capability_id AND target.delete_flag = 0
              ))
          OR (lower(child.capability_type) = 'cli'
              AND NOT EXISTS (
                  SELECT 1 FROM capability_cli target
                  WHERE target.id = child.capability_id AND target.delete_flag = 0
              ))
          OR (lower(child.capability_type) = 'mcp_hub'
              AND NOT EXISTS (
                  SELECT 1 FROM capability_mcp_hub target
                  WHERE target.id = child.capability_id AND target.delete_flag = 0
              ))
          OR (lower(child.capability_type) = 'skill_hub'
              AND NOT EXISTS (
                  SELECT 1 FROM capability_skill_hub target
                  WHERE target.id = child.capability_id AND target.delete_flag = 0
              ))
      )
    UNION ALL
    SELECT 'capability_mcp.hub_mcp_id -> capability_mcp_hub',
           COUNT(*)
    FROM capability_mcp child
    LEFT JOIN capability_mcp_hub parent ON parent.id = child.hub_mcp_id
    WHERE child.delete_flag = 0
      AND child.hub_mcp_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_skill.hub_skill_id -> capability_skill_hub',
           COUNT(*)
    FROM capability_skill child
    LEFT JOIN capability_skill_hub parent ON parent.id = child.hub_skill_id
    WHERE child.delete_flag = 0
      AND child.hub_skill_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_mcp_follow.hub_mcp_id -> capability_mcp_hub',
           COUNT(*)
    FROM capability_mcp_follow child
    LEFT JOIN capability_mcp_hub parent ON parent.id = child.hub_mcp_id
    WHERE child.delete_flag = 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_skill_follow.hub_skill_id -> capability_skill_hub',
           COUNT(*)
    FROM capability_skill_follow child
    LEFT JOIN capability_skill_hub parent ON parent.id = child.hub_skill_id
    WHERE child.delete_flag = 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_mcp_hub.source_mcp_id -> capability_mcp',
           COUNT(*)
    FROM capability_mcp_hub child
    LEFT JOIN capability_mcp parent ON parent.id = child.source_mcp_id
    WHERE child.delete_flag = 0
      AND child.source_mcp_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_skill_hub.source_skill_id -> capability_skill',
           COUNT(*)
    FROM capability_skill_hub child
    LEFT JOIN capability_skill parent ON parent.id = child.source_skill_id
    WHERE child.delete_flag = 0
      AND child.source_skill_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_skill.origin_skill_id -> capability_skill',
           COUNT(*)
    FROM capability_skill child
    LEFT JOIN capability_skill parent ON parent.id = child.origin_skill_id
    WHERE child.delete_flag = 0
      AND child.origin_skill_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
) checks
ORDER BY reference_name;

-- ------------------------------------------------------------
-- 32. Reference checks: documents and folders
-- ------------------------------------------------------------
SELECT '32_reference_document' AS section,
       reference_name,
       dangling_count
FROM (
    SELECT 'agent_document.session_id -> agent_session' AS reference_name,
           COUNT(*) AS dangling_count
    FROM agent_document child
    LEFT JOIN agent_session parent ON parent.id = child.session_id
    WHERE child.delete_flag = 0
      AND child.session_id IS NOT NULL
      AND child.session_id <> 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'agent_document.folder_id -> agent_document_folder',
           COUNT(*)
    FROM agent_document child
    LEFT JOIN agent_document_folder parent ON parent.id = child.folder_id
    WHERE child.delete_flag = 0
      AND child.folder_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
    UNION ALL
    SELECT 'agent_document_folder.parent_id -> agent_document_folder',
           COUNT(*)
    FROM agent_document_folder child
    LEFT JOIN agent_document_folder parent ON parent.id = child.parent_id
    WHERE child.delete_flag = FALSE
      AND child.parent_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag = TRUE)
) checks
ORDER BY reference_name;

-- ------------------------------------------------------------
-- 33. Legacy configuration and templates
-- ------------------------------------------------------------
SELECT '33_system_config_templates' AS section,
       id,
       config_group,
       config_key,
       is_secret,
       delete_flag,
       length(config_value) AS value_length,
       updated_at
FROM agent_system_config
WHERE config_key IN ('user.resource-template', 'tenant.resource-template')
ORDER BY config_key, id;

-- ------------------------------------------------------------
-- 34. Identity provider scope and legacy resource_template
-- ------------------------------------------------------------
SELECT '34_identity_provider_scope_template' AS section,
       p.id,
       p.code,
       p.name,
       p.scope_kind,
       p.tenant_id,
       p.delete_flag,
       CASE
           WHEN COALESCE(to_jsonb(p)->'resource_template', 'null'::jsonb)
                NOT IN ('null'::jsonb, '{}'::jsonb, '[]'::jsonb)
           THEN TRUE
           ELSE FALSE
       END AS has_resource_template
FROM agent_identity_provider p
ORDER BY p.id;

-- ------------------------------------------------------------
-- 35. Role and permission summary
-- ------------------------------------------------------------
SELECT '35_role_permission_summary' AS section,
       r.id AS role_id,
       r.code,
       r.tenant_id,
       t.tenant_kind,
       COUNT(rp.permission_id) AS active_permission_count,
       COUNT(*) FILTER (WHERE p.code LIKE 'admin:%') AS admin_permission_count,
       COUNT(*) FILTER (WHERE p.code IN (
           'model:provider:tenant', 'instance:tenant', 'application:tenant:manage'
       )) AS shared_manage_permission_count,
       COUNT(*) FILTER (WHERE p.code = 'capability:cli:publish') AS has_cli_publish,
       COUNT(*) FILTER (WHERE p.code = 'capability:cli:install') AS has_cli_install
FROM sys_role r
LEFT JOIN sys_tenant t ON t.id = r.tenant_id
LEFT JOIN sys_role_permission rp
  ON rp.role_id = r.id
 AND (rp.status IS NULL OR rp.status = 'ACTIVE')
LEFT JOIN sys_permission p ON p.id = rp.permission_id
GROUP BY r.id, r.code, r.tenant_id, t.tenant_kind
ORDER BY r.id;

-- ------------------------------------------------------------
-- 36. Ordinary roles holding admin permissions
-- ------------------------------------------------------------
SELECT '36_ordinary_role_admin_permissions' AS section,
       r.id AS role_id,
       r.code,
       r.tenant_id,
       p.code AS permission_code
FROM sys_role r
JOIN sys_role_permission rp
  ON rp.role_id = r.id
 AND (rp.status IS NULL OR rp.status = 'ACTIVE')
JOIN sys_permission p ON p.id = rp.permission_id
WHERE r.code IN ('USER', 'DEMO')
  AND p.code LIKE 'admin:%'
ORDER BY r.id, p.code;

-- ------------------------------------------------------------
-- 37. Capability permission catalogue (CLI / Skill publish / install)
-- ------------------------------------------------------------
SELECT '37_capability_permission_catalog' AS section,
       p.id,
       p.code,
       p.name,
       p.type,
       p.parent_id,
       parent.code AS parent_code,
       p.sort,
       p.status
FROM sys_permission p
LEFT JOIN sys_permission parent ON parent.id = p.parent_id
WHERE p.code LIKE 'capability:cli:%'
   OR p.code IN ('capability:skill:publish', 'capability:skill:install')
ORDER BY p.parent_id, p.sort, p.id;

-- ------------------------------------------------------------
-- 38. Enterprise canonical resource gaps (providers, default routes,
--     GROUP_ROUTER, PROJECT_ROUTER, enterprises completions)
-- ------------------------------------------------------------
SELECT '38_enterprise_canonical_resource_gaps' AS section,
       tenant.id AS enterprise_id,
       tenant.code,
       tenant.name,
       (SELECT COUNT(*)
        FROM agent_model_provider provider
        WHERE provider.tenant_id = tenant.id
          AND provider.owner_scope = 'ENTERPRISE'
          AND provider.delete_flag = 0) AS enterprise_provider_count,
       (SELECT COUNT(*)
        FROM agent_model_route route
        WHERE route.tenant_id = tenant.id
          AND route.owner_scope = 'ENTERPRISE'
          AND route.is_default = TRUE
          AND route.delete_flag = 0) AS enterprise_default_route_count,
       (SELECT COUNT(*)
        FROM agent_instance instance
        WHERE instance.tenant_id = tenant.id
          AND instance.owner_scope = 'ENTERPRISE'
          AND instance.delete_flag = 0
          AND instance.instance_role = 'GROUP_ROUTER') AS group_router_count,
       (SELECT COUNT(*)
        FROM agent_instance instance
        WHERE instance.tenant_id = tenant.id
          AND instance.owner_scope = 'ENTERPRISE'
          AND instance.delete_flag = 0
          AND instance.instance_role = 'PROJECT_ROUTER') AS project_router_count,
       (SELECT COUNT(*)
        FROM agent_completions completion
        WHERE completion.tenant_id = tenant.id
          AND COALESCE(to_jsonb(completion)->>'owner_scope', 'ENTERPRISE') = 'ENTERPRISE'
          AND completion.delete_flag = 0) AS active_enterprise_completion_count
FROM sys_tenant tenant
WHERE tenant.tenant_kind = 'ENTERPRISE'
  AND tenant.delete_flag = 0
ORDER BY tenant.id;

-- ------------------------------------------------------------
-- 39. Hub conflict candidates after projecting tenant/scope mapping
-- ------------------------------------------------------------
WITH hub_projection AS (
    SELECT 'capability_mcp_hub' AS hub_type,
           hub.id,
           hub.name,
           hub.source_mcp_id AS source_id,
           hub.version,
           hub.updated_at,
           CASE
               WHEN hub.scope_kind = 'PLATFORM' THEN 'PLATFORM'
               WHEN hub.scope_kind = 'ENTERPRISE' THEN 'ENTERPRISE'
               WHEN tenant.tenant_kind = 'PLATFORM' THEN 'PLATFORM'
               ELSE 'ENTERPRISE'
           END AS projected_scope,
           CASE
               WHEN hub.scope_kind = 'PLATFORM' THEN (
                   SELECT platform.id FROM sys_tenant platform
                   WHERE platform.tenant_kind = 'PLATFORM'
                   ORDER BY platform.id LIMIT 1
               )
               WHEN tenant.tenant_kind = 'PLATFORM' AND hub.scope_kind IN ('TENANT', 'ORGANIZATION')
                   THEN tenant.id
               WHEN tenant.tenant_kind = 'ORGANIZATION'
                   THEN COALESCE(tenant.root_enterprise_id, tenant.id)
               ELSE tenant.id
           END AS projected_tenant_id
    FROM capability_mcp_hub hub
    LEFT JOIN sys_tenant tenant ON tenant.id = hub.tenant_id
    WHERE hub.delete_flag = 0
    UNION ALL
    SELECT 'capability_skill_hub',
           hub.id,
           hub.name,
           hub.source_skill_id,
           hub.version,
           hub.updated_at,
           CASE
               WHEN hub.scope_kind = 'PLATFORM' THEN 'PLATFORM'
               WHEN hub.scope_kind = 'ENTERPRISE' THEN 'ENTERPRISE'
               WHEN tenant.tenant_kind = 'PLATFORM' THEN 'PLATFORM'
               ELSE 'ENTERPRISE'
           END,
           CASE
               WHEN hub.scope_kind = 'PLATFORM' THEN (
                   SELECT platform.id FROM sys_tenant platform
                   WHERE platform.tenant_kind = 'PLATFORM'
                   ORDER BY platform.id LIMIT 1
               )
               WHEN tenant.tenant_kind = 'PLATFORM' AND hub.scope_kind IN ('TENANT', 'ORGANIZATION')
                   THEN tenant.id
               WHEN tenant.tenant_kind = 'ORGANIZATION'
                   THEN COALESCE(tenant.root_enterprise_id, tenant.id)
               ELSE tenant.id
           END
    FROM capability_skill_hub hub
    LEFT JOIN sys_tenant tenant ON tenant.id = hub.tenant_id
    WHERE hub.delete_flag = 0
)
SELECT '39_hub_projected_conflicts' AS section,
       hub_type,
       conflict_type,
       projected_scope,
       projected_tenant_id,
       conflict_key,
       COUNT(*) AS row_count,
       string_agg(id::text, ',' ORDER BY version DESC NULLS LAST,
                  updated_at DESC NULLS LAST, id DESC) AS ids
FROM (
    SELECT hub_type,
           'same_source' AS conflict_type,
           projected_scope,
           projected_tenant_id,
           'source=' || source_id::text AS conflict_key,
           id,
           version,
           updated_at
    FROM hub_projection
    WHERE source_id IS NOT NULL
    UNION ALL
    SELECT hub_type,
           'same_name',
           projected_scope,
           projected_tenant_id,
           'name=' || btrim(name),
           id,
           version,
           updated_at
    FROM hub_projection
    WHERE btrim(COALESCE(name, '')) <> ''
) conflict_rows
GROUP BY hub_type, conflict_type, projected_scope, projected_tenant_id, conflict_key
HAVING COUNT(*) > 1
ORDER BY hub_type, conflict_type, projected_tenant_id, conflict_key;

-- ------------------------------------------------------------
-- 40. Personal GROUP_ROUTER / PROJECT_ROUTER rows to archive and remap
-- ------------------------------------------------------------
SELECT '40_personal_shared_router_instances' AS section,
       instance.id,
       instance.tenant_id,
       tenant.tenant_kind,
       tenant.root_enterprise_id,
       instance.name,
       instance.instance_role,
       instance.model_route_id,
       instance.created_by,
       instance.updated_at
FROM agent_instance instance
LEFT JOIN sys_tenant tenant ON tenant.id = instance.tenant_id
WHERE instance.delete_flag = 0
  AND instance.owner_scope = 'USER'
  AND instance.instance_role IN ('GROUP_ROUTER', 'PROJECT_ROUTER')
ORDER BY instance.id;

-- ------------------------------------------------------------
-- 41. Resource template item type distribution
-- ------------------------------------------------------------
SELECT '41_template_item_type_distribution' AS section,
       config.config_key,
       COALESCE(item.elem->>'type', '<missing>') AS item_type,
       COUNT(*) AS item_count
FROM agent_system_config config
LEFT JOIN LATERAL jsonb_array_elements(
    CASE
        WHEN config.config_value IS NOT NULL
         AND left(btrim(config.config_value), 1) = '['
         AND jsonb_typeof(config.config_value::jsonb) = 'array'
            THEN config.config_value::jsonb
        ELSE '[]'::jsonb
    END
) AS item(elem) ON TRUE
WHERE config.config_key IN ('user.resource-template', 'tenant.resource-template')
  AND config.delete_flag = 0
GROUP BY config.config_key, COALESCE(item.elem->>'type', '<missing>')
ORDER BY config.config_key, item_type;

-- ------------------------------------------------------------
-- 42. Legacy user template copy candidates (exact enterprise match)
-- ------------------------------------------------------------
SELECT '42_personal_template_copy_candidates' AS section,
       resource_type,
       COUNT(*) AS candidate_count
FROM (
    SELECT 'agent_model_provider' AS resource_type
    FROM agent_model_provider user_provider
    JOIN sys_tenant tenant ON tenant.id = user_provider.tenant_id
    WHERE user_provider.delete_flag = 0
      AND user_provider.owner_scope = 'USER'
      AND user_provider.api_key_id IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM agent_api_key api_key
          WHERE api_key.provider_id = user_provider.id AND api_key.delete_flag = 0
      )
      AND EXISTS (
          SELECT 1 FROM agent_model_provider enterprise_provider
          WHERE enterprise_provider.delete_flag = 0
            AND enterprise_provider.owner_scope = 'ENTERPRISE'
            AND enterprise_provider.tenant_id = COALESCE(tenant.root_enterprise_id, tenant.id)
            AND enterprise_provider.name = user_provider.name
            AND enterprise_provider.base_url IS NOT DISTINCT FROM user_provider.base_url
            AND enterprise_provider.config IS NOT DISTINCT FROM user_provider.config
      )
    UNION ALL
    SELECT 'agent_model_route'
    FROM agent_model_route user_route
    JOIN agent_model_provider user_provider
      ON user_provider.id = user_route.provider_id
     AND user_provider.owner_scope = 'USER'
     AND user_provider.delete_flag = 0
    JOIN sys_tenant tenant ON tenant.id = user_route.tenant_id
    WHERE user_route.delete_flag = 0
      AND user_route.owner_scope = 'USER'
      AND EXISTS (
          SELECT 1
          FROM agent_model_route enterprise_route
          JOIN agent_model_provider enterprise_provider
            ON enterprise_provider.id = enterprise_route.provider_id
           AND enterprise_provider.delete_flag = 0
           AND enterprise_provider.owner_scope = 'ENTERPRISE'
           AND enterprise_provider.name = user_provider.name
           AND enterprise_provider.base_url IS NOT DISTINCT FROM user_provider.base_url
          WHERE enterprise_route.delete_flag = 0
            AND enterprise_route.owner_scope = 'ENTERPRISE'
            AND enterprise_route.tenant_id = COALESCE(tenant.root_enterprise_id, tenant.id)
            AND enterprise_route.model_name = user_route.model_name
            AND enterprise_route.company IS NOT DISTINCT FROM user_route.company
      )
    UNION ALL
    SELECT 'agent_instance'
    FROM agent_instance user_instance
    JOIN sys_tenant tenant ON tenant.id = user_instance.tenant_id
    WHERE user_instance.delete_flag = 0
      AND user_instance.owner_scope = 'USER'
      AND EXISTS (
          SELECT 1 FROM agent_instance enterprise_instance
          WHERE enterprise_instance.delete_flag = 0
            AND enterprise_instance.owner_scope = 'ENTERPRISE'
            AND enterprise_instance.tenant_id = COALESCE(tenant.root_enterprise_id, tenant.id)
            AND enterprise_instance.name = user_instance.name
            AND enterprise_instance.instance_role = user_instance.instance_role
            AND enterprise_instance.business_type IS NOT DISTINCT FROM user_instance.business_type
            AND enterprise_instance.system_prompt IS NOT DISTINCT FROM user_instance.system_prompt
      )
) candidates
GROUP BY resource_type
ORDER BY resource_type;
