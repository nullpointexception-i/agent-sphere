-- ============================================================
-- V234: Resource ownership data migration
--
-- Canonicalizes legacy resources into the four accepted ownership
-- scopes and enterprise-root layout:
--   * tenant.resource-template rewritten as the enterprise-only template
--   * Completions canonicalized per enterprise root and business_type
--   * Models / Instances / API keys converged to enterprise canonical rows
--   * MCP / Skill Hub scope converged and duplicate entries merged
--   * Applications / Projects / Documents scope and references repaired
--   * Built-in role permission matrix rebuilt
--
-- All archives are logical (delete_flag), preserving audit data.
-- ============================================================

DROP TABLE IF EXISTS tmp_v234_completion_types;
DROP TABLE IF EXISTS tmp_v234_template_source_items;
DROP TABLE IF EXISTS tmp_v234_template_provider;
DROP TABLE IF EXISTS tmp_v234_template_route;
DROP TABLE IF EXISTS tmp_v234_template_instances;
DROP TABLE IF EXISTS tmp_v234_template_completions;
DROP TABLE IF EXISTS tmp_v234_tenant_template;
DROP TABLE IF EXISTS tmp_v234_tenant_template_id;
DROP TABLE IF EXISTS tmp_v234_tenant_scope;
DROP TABLE IF EXISTS tmp_v234_enterprise_tenants;
DROP TABLE IF EXISTS tmp_v234_provider_rank;
DROP TABLE IF EXISTS tmp_v234_provider_map;
DROP TABLE IF EXISTS tmp_v234_route_map;
DROP TABLE IF EXISTS tmp_v234_enterprise_provider;
DROP TABLE IF EXISTS tmp_v234_enterprise_route;
DROP TABLE IF EXISTS tmp_v234_instance_router_rank;
DROP TABLE IF EXISTS tmp_v234_personal_routers;
DROP TABLE IF EXISTS tmp_v234_instance_map;
DROP TABLE IF EXISTS tmp_v234_enterprise_instance;
DROP TABLE IF EXISTS tmp_v234_completion_candidates;
DROP TABLE IF EXISTS tmp_v234_completion_canonical;
DROP TABLE IF EXISTS tmp_v234_completion_map;
DROP TABLE IF EXISTS tmp_v234_user_default_route;
DROP TABLE IF EXISTS tmp_v234_cleanup_user_routes;
DROP TABLE IF EXISTS tmp_v234_app_key_renames;
DROP TABLE IF EXISTS tmp_v234_mcp_hub_map;
DROP TABLE IF EXISTS tmp_v234_mcp_hub_name_map;
DROP TABLE IF EXISTS tmp_v234_mcp_follow_remap;
DROP TABLE IF EXISTS tmp_v234_mcp_hub_merge_counts;
DROP TABLE IF EXISTS tmp_v234_skill_hub_map;
DROP TABLE IF EXISTS tmp_v234_skill_hub_name_map;
DROP TABLE IF EXISTS tmp_v234_skill_follow_remap;
DROP TABLE IF EXISTS tmp_v234_skill_hub_merge_counts;
DROP TABLE IF EXISTS tmp_v234_role_matrix;

-- ------------------------------------------------------------
-- Constants and shared helpers
-- ------------------------------------------------------------
CREATE TEMP TABLE tmp_v234_completion_types (
    business_type VARCHAR(64) PRIMARY KEY,
    sort_order    INT NOT NULL
);

INSERT INTO tmp_v234_completion_types (business_type, sort_order)
VALUES
    ('resume_parse', 1),
    ('five_dim_match', 2),
    ('outreach', 3),
    ('nl_search', 4),
    ('org_collect', 5),
    ('recommend_reason', 6),
    ('interview_questions', 7),
    ('profile_generate', 8);

CREATE TEMP TABLE tmp_v234_tenant_scope AS
SELECT t.id AS tenant_id,
       t.tenant_kind,
       CASE
           WHEN t.tenant_kind = 'PLATFORM' THEN t.id
           WHEN t.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION')
               THEN COALESCE(t.root_enterprise_id, t.id)
           ELSE t.id
       END AS enterprise_root_id
FROM sys_tenant t;

CREATE TEMP TABLE tmp_v234_enterprise_tenants AS
SELECT t.id AS enterprise_id
FROM sys_tenant t
WHERE t.tenant_kind = 'ENTERPRISE'
  AND t.delete_flag = 0;

-- ------------------------------------------------------------
-- 1. Rewrite tenant.resource-template (enterprise default template)
--    and retire user.resource-template
-- ------------------------------------------------------------
CREATE TEMP TABLE tmp_v234_template_source_items AS
SELECT 1 AS source_priority,
       item.ordinality::INT AS item_order,
       item.elem AS item
FROM (
    SELECT config.config_value::jsonb AS arr
    FROM agent_system_config config
    WHERE config.config_key = 'tenant.resource-template'
      AND config.delete_flag = 0
      AND left(btrim(config.config_value), 1) = '['
    ORDER BY config.id
    LIMIT 1
) source,
LATERAL jsonb_array_elements(
    CASE
        WHEN jsonb_typeof(source.arr) = 'array' THEN source.arr
        ELSE '[]'::jsonb
    END
) WITH ORDINALITY AS item(elem, ordinality)
UNION ALL
SELECT 2,
       item.ordinality::INT,
       item.elem
FROM (
    SELECT config.config_value::jsonb AS arr
    FROM agent_system_config config
    WHERE config.config_key = 'user.resource-template'
      AND config.delete_flag = 0
      AND left(btrim(config.config_value), 1) = '['
    ORDER BY config.id
    LIMIT 1
) source,
LATERAL jsonb_array_elements(
    CASE
        WHEN jsonb_typeof(source.arr) = 'array' THEN source.arr
        ELSE '[]'::jsonb
    END
) WITH ORDINALITY AS item(elem, ordinality);

CREATE TEMP TABLE tmp_v234_template_provider AS
WITH picked AS (
    SELECT COALESCE((
        SELECT source.item
        FROM tmp_v234_template_source_items source
        WHERE source.item->>'type' = 'model_provider'
        ORDER BY source.source_priority, source.item_order
        LIMIT 1
    ), '{}'::jsonb) AS item
),
resolved AS (
    SELECT COALESCE(NULLIF(btrim(picked.item->>'name'), ''), 'Tenant Default Provider') AS provider_name,
           COALESCE(NULLIF(btrim(picked.item->>'baseUrl'), ''), 'https://api.example.com') AS base_url,
           NULLIF(btrim(picked.item->>'config'), '') AS config_text
    FROM picked
)
SELECT provider_name,
       jsonb_build_object(
           'type', 'model_provider',
           'name', provider_name,
           'baseUrl', base_url
       ) || CASE
                WHEN config_text IS NOT NULL
                    THEN jsonb_build_object('config', config_text)
                ELSE '{}'::jsonb
            END AS item
FROM resolved;

CREATE TEMP TABLE tmp_v234_template_route AS
WITH picked AS (
    SELECT COALESCE((
        SELECT source.item
        FROM tmp_v234_template_source_items source
        WHERE source.item->>'type' = 'model_route'
        ORDER BY source.source_priority, source.item_order
        LIMIT 1
    ), '{}'::jsonb) AS item
),
resolved AS (
    SELECT COALESCE(NULLIF(btrim(picked.item->>'modelName'), ''), 'deepseek-flash') AS model_name,
           COALESCE(NULLIF(btrim(picked.item->>'company'), ''), 'deepseek') AS company,
           CASE
               WHEN (picked.item->>'maxInputTokens') ~ '^[0-9]+$'
                   THEN (picked.item->>'maxInputTokens')::BIGINT
               ELSE 128000
           END AS max_input_tokens,
           CASE
               WHEN (picked.item->>'maxOutputTokens') ~ '^[0-9]+$'
                   THEN (picked.item->>'maxOutputTokens')::BIGINT
               ELSE 4096
           END AS max_output_tokens,
           lower(COALESCE(picked.item->>'supportsAttachment', 'false')) = 'true' AS supports_attachment,
           (SELECT provider_name FROM tmp_v234_template_provider LIMIT 1) AS provider_name
    FROM picked
)
SELECT model_name,
       jsonb_build_object(
           'type', 'model_route',
           'provider', provider_name,
           'modelName', model_name,
           'company', company,
           'maxInputTokens', max_input_tokens,
           'maxOutputTokens', max_output_tokens,
           'isDefault', TRUE,
           'supportsAttachment', supports_attachment
       ) AS item
FROM resolved;

CREATE TEMP TABLE tmp_v234_template_instances AS
WITH file_items AS (
    SELECT CASE
               WHEN upper(btrim(COALESCE(source.item->>'instanceRole', ''))) = 'PROJECT_ROUTER'
                   THEN 'PROJECT_ROUTER'
               WHEN upper(btrim(COALESCE(source.item->>'instanceRole', ''))) IN ('GROUP_ROUTER', '')
                   THEN 'GROUP_ROUTER'
               ELSE NULL
           END AS instance_role,
           source.item,
           source.source_priority,
           source.item_order
    FROM tmp_v234_template_source_items source
    WHERE source.item->>'type' = 'instance'
),
picked AS (
    SELECT fi.instance_role,
           fi.item
    FROM (
        SELECT file_items.instance_role,
               file_items.item,
               ROW_NUMBER() OVER (
                   PARTITION BY file_items.instance_role
                   ORDER BY file_items.source_priority, file_items.item_order
               ) AS rn
        FROM file_items
        WHERE file_items.instance_role IS NOT NULL
    ) fi
    WHERE fi.rn = 1
),
resolved AS (
    SELECT roles.instance_role,
           COALESCE(picked.item, '{}'::jsonb) AS item
    FROM (VALUES ('GROUP_ROUTER'), ('PROJECT_ROUTER')) AS roles(instance_role)
    LEFT JOIN picked ON picked.instance_role = roles.instance_role
),
final AS (
    SELECT instance_role,
           COALESCE(NULLIF(btrim(item->>'name'), ''),
               CASE WHEN instance_role = 'GROUP_ROUTER' THEN 'Group Router'
                    ELSE 'Project Assistant' END) AS instance_name,
           COALESCE(NULLIF(btrim(item->>'description'), ''),
               CASE WHEN instance_role = 'GROUP_ROUTER'
                        THEN 'Enterprise group-level dispatcher'
                    ELSE 'Enterprise project assistant' END) AS description,
           COALESCE(NULLIF(btrim(item->>'businessType'), ''), 'SUPER_AGENT') AS business_type,
           NULLIF(item->>'systemPrompt', '') AS system_prompt,
           CASE
               WHEN lower(COALESCE(item->>'allowConsoleSession', '')) = 'true' THEN TRUE
               WHEN lower(COALESCE(item->>'allowConsoleSession', '')) = 'false' THEN FALSE
               ELSE instance_role = 'PROJECT_ROUTER'
           END AS allow_console_session,
           lower(COALESCE(item->>'allowWidgetSession', 'false')) = 'true' AS allow_widget_session,
           (SELECT model_name FROM tmp_v234_template_route LIMIT 1) AS route_model_name
    FROM resolved
)
SELECT instance_role,
       instance_name,
       description,
       business_type,
       system_prompt,
       allow_console_session,
       allow_widget_session,
       route_model_name,
       jsonb_build_object(
           'type', 'instance',
           'name', instance_name,
           'description', description,
           'businessType', business_type,
           'instanceRole', instance_role,
           'route', route_model_name,
           'allowConsoleSession', allow_console_session,
           'allowWidgetSession', allow_widget_session
       ) || CASE
                WHEN system_prompt IS NOT NULL
                    THEN jsonb_build_object('systemPrompt', system_prompt)
                ELSE '{}'::jsonb
            END AS item
FROM final;

CREATE TEMP TABLE tmp_v234_template_completions AS
WITH source_completions AS (
    SELECT bt.business_type,
           bt.sort_order,
           COALESCE((
               SELECT source.item
               FROM tmp_v234_template_source_items source
               WHERE source.item->>'type' = 'completions'
                 AND source.item->>'businessType' = bt.business_type
               ORDER BY source.source_priority, source.item_order
               LIMIT 1
           ), '{}'::jsonb) AS item
    FROM tmp_v234_completion_types bt
),
resolved AS (
    SELECT business_type,
           sort_order,
           COALESCE(NULLIF(btrim(item->>'name'), ''), business_type) AS name,
           NULLIF(btrim(item->>'description'), '') AS description,
           NULLIF(btrim(item->>'promptSystem'), '') AS prompt_system,
           COALESCE(NULLIF(item->>'promptUser', ''), '{{input}}') AS prompt_user,
           NULLIF(btrim(item->>'inputSchema'), '') AS input_schema,
           NULLIF(btrim(item->>'outputSchema'), '') AS output_schema,
           NULLIF(btrim(item->>'config'), '') AS config,
           NULLIF(btrim(item->>'remark'), '') AS remark,
           (SELECT model_name FROM tmp_v234_template_route LIMIT 1) AS route_model_name
    FROM source_completions
)
SELECT business_type,
       sort_order,
       name,
       description,
       prompt_system,
       prompt_user,
       input_schema,
       output_schema,
       config,
       remark,
       route_model_name,
       jsonb_build_object(
           'type', 'completions',
           'name', name,
           'businessType', business_type,
           'route', route_model_name,
           'promptUser', prompt_user
       ) || CASE WHEN description IS NOT NULL THEN jsonb_build_object('description', description) ELSE '{}'::jsonb END
         || CASE WHEN prompt_system IS NOT NULL THEN jsonb_build_object('promptSystem', prompt_system) ELSE '{}'::jsonb END
         || CASE WHEN input_schema IS NOT NULL THEN jsonb_build_object('inputSchema', input_schema) ELSE '{}'::jsonb END
         || CASE WHEN output_schema IS NOT NULL THEN jsonb_build_object('outputSchema', output_schema) ELSE '{}'::jsonb END
         || CASE WHEN config IS NOT NULL THEN jsonb_build_object('config', config) ELSE '{}'::jsonb END
         || CASE WHEN remark IS NOT NULL THEN jsonb_build_object('remark', remark) ELSE '{}'::jsonb END AS item
FROM resolved;

CREATE TEMP TABLE tmp_v234_tenant_template AS
SELECT jsonb_agg(part.item ORDER BY part.sort_order) AS template_json
FROM (
    SELECT 1 AS sort_order, item FROM tmp_v234_template_provider
    UNION ALL
    SELECT 2, item FROM tmp_v234_template_route
    UNION ALL
    SELECT 3, item FROM tmp_v234_template_instances WHERE instance_role = 'GROUP_ROUTER'
    UNION ALL
    SELECT 4, item FROM tmp_v234_template_instances WHERE instance_role = 'PROJECT_ROUTER'
    UNION ALL
    SELECT 100 + sort_order, item FROM tmp_v234_template_completions
) part;

CREATE TEMP TABLE tmp_v234_tenant_template_id AS
SELECT MIN(config.id) AS id
FROM agent_system_config config
WHERE config.config_key = 'tenant.resource-template'
  AND config.delete_flag = 0;

UPDATE agent_system_config config
SET config_value = (SELECT template_json::text FROM tmp_v234_tenant_template),
    config_group = 'tenant',
    is_secret = FALSE,
    delete_flag = 0,
    updated_at = NOW(),
    updated_by = 'system'
WHERE config.id = (SELECT id FROM tmp_v234_tenant_template_id)
  AND (SELECT id FROM tmp_v234_tenant_template_id) IS NOT NULL;

UPDATE agent_system_config config
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE config.config_key = 'tenant.resource-template'
  AND config.delete_flag = 0
  AND config.id <> (SELECT id FROM tmp_v234_tenant_template_id);

INSERT INTO agent_system_config (config_group, config_key, config_value, is_secret, description)
SELECT 'tenant',
       'tenant.resource-template',
       (SELECT template_json::text FROM tmp_v234_tenant_template),
       FALSE,
       'Default enterprise resource template (JSON array, no API keys)'
WHERE (SELECT id FROM tmp_v234_tenant_template_id) IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_system_config config
      WHERE config.config_key = 'tenant.resource-template'
        AND config.delete_flag = 0
  );

UPDATE agent_system_config config
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE config.config_key = 'user.resource-template'
  AND config.delete_flag = 0;

-- ------------------------------------------------------------
-- 2. Model providers, routes and API keys
-- ------------------------------------------------------------
-- 2.1 Legacy shared scopes converge to the enterprise root.
UPDATE agent_model_provider provider
SET owner_scope = 'ENTERPRISE',
    tenant_id = scope.enterprise_root_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_tenant_scope scope
WHERE provider.tenant_id = scope.tenant_id
  AND provider.owner_scope IN ('TENANT', 'ORGANIZATION')
  AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION');

-- Platform-scope legacy shared model resources are archived for audit;
-- they are not exposed to enterprise tenants.
UPDATE agent_model_provider provider
SET owner_scope = 'PLATFORM',
    delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE provider.owner_scope IN ('TENANT', 'ORGANIZATION')
   OR provider.owner_scope IS NULL
   OR provider.owner_scope NOT IN ('USER', 'ENTERPRISE', 'PLATFORM');

UPDATE agent_model_provider provider
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE provider.owner_scope = 'PLATFORM'
  AND provider.delete_flag = 0;

-- Clear non-USER route defaults before remapping scopes to avoid
-- transient conflicts with the legacy default-owner unique index.
UPDATE agent_model_route route
SET is_default = FALSE,
    updated_at = NOW(),
    updated_by = 'system'
FROM agent_model_provider provider
WHERE provider.id = route.provider_id
  AND route.delete_flag = 0
  AND route.is_default = TRUE
  AND (route.owner_scope <> 'USER'
       OR provider.owner_scope <> 'USER'
       OR route.owner_scope IS DISTINCT FROM provider.owner_scope
       OR route.tenant_id IS DISTINCT FROM provider.tenant_id);

-- Routes follow their provider ownership.
UPDATE agent_model_route route
SET owner_scope = provider.owner_scope,
    tenant_id = provider.tenant_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM agent_model_provider provider
WHERE provider.id = route.provider_id
  AND (route.owner_scope IS DISTINCT FROM provider.owner_scope
       OR route.tenant_id IS DISTINCT FROM provider.tenant_id);

UPDATE agent_model_route route
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE route.owner_scope = 'PLATFORM'
  AND route.delete_flag = 0;

-- API keys follow their provider ownership.
UPDATE agent_api_key api_key
SET owner_scope = provider.owner_scope,
    tenant_id = provider.tenant_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM agent_model_provider provider
WHERE provider.id = api_key.provider_id
  AND (api_key.owner_scope IS DISTINCT FROM provider.owner_scope
       OR api_key.tenant_id IS DISTINCT FROM provider.tenant_id);

UPDATE agent_api_key api_key
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM agent_model_provider provider
WHERE provider.id = api_key.provider_id
  AND provider.delete_flag <> 0
  AND api_key.delete_flag = 0;

-- 2.2 Resolve duplicate provider names per scope/owner.
CREATE TEMP TABLE tmp_v234_provider_rank AS
SELECT provider.id,
       provider.tenant_id,
       provider.owner_scope,
       CASE
           WHEN provider.owner_scope = 'USER' THEN COALESCE(provider.created_by, '')
           ELSE ''
       END AS owner_key,
       provider.name,
       ROW_NUMBER() OVER (
           PARTITION BY provider.tenant_id,
                        provider.owner_scope,
                        CASE
                            WHEN provider.owner_scope = 'USER' THEN COALESCE(provider.created_by, '')
                            ELSE ''
                        END,
                        provider.name
           ORDER BY (provider.api_key_id IS NOT NULL) DESC,
                    (SELECT COUNT(*)
                     FROM agent_model_route route
                     WHERE route.provider_id = provider.id
                       AND route.delete_flag = 0) DESC,
                    provider.updated_at DESC NULLS LAST,
                    provider.id ASC
       ) AS rn
FROM agent_model_provider provider
WHERE provider.delete_flag = 0
  AND provider.owner_scope IN ('USER', 'ENTERPRISE');

CREATE TEMP TABLE tmp_v234_provider_map AS
SELECT duplicate_provider.id AS old_provider_id,
       canonical_provider.id AS canonical_provider_id
FROM tmp_v234_provider_rank duplicate_provider
JOIN tmp_v234_provider_rank canonical_provider
  ON canonical_provider.rn = 1
 AND canonical_provider.tenant_id = duplicate_provider.tenant_id
 AND canonical_provider.owner_scope = duplicate_provider.owner_scope
 AND canonical_provider.owner_key = duplicate_provider.owner_key
 AND canonical_provider.name = duplicate_provider.name
WHERE duplicate_provider.rn > 1;

-- Routes that duplicate an existing canonical route model are remapped
-- to the canonical route; other routes move to the canonical provider.
CREATE TEMP TABLE tmp_v234_route_map AS
SELECT loser_route.id AS old_route_id,
       loser_route.is_default AS old_is_default,
       (
           SELECT canonical_route.id
           FROM agent_model_route canonical_route
           WHERE canonical_route.provider_id = provider_map.canonical_provider_id
             AND canonical_route.delete_flag = 0
             AND canonical_route.model_name = loser_route.model_name
           ORDER BY canonical_route.is_default DESC,
                    canonical_route.updated_at DESC NULLS LAST,
                    canonical_route.id ASC
           LIMIT 1
       ) AS canonical_route_id
FROM agent_model_route loser_route
JOIN tmp_v234_provider_map provider_map
  ON provider_map.old_provider_id = loser_route.provider_id
WHERE loser_route.delete_flag = 0;

DELETE FROM tmp_v234_route_map
WHERE canonical_route_id IS NULL
   OR canonical_route_id = old_route_id;

UPDATE agent_model_route route
SET provider_id = provider_map.canonical_provider_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_provider_map provider_map
WHERE provider_map.old_provider_id = route.provider_id
  AND route.delete_flag = 0
  AND NOT EXISTS (
      SELECT 1 FROM tmp_v234_route_map route_map
      WHERE route_map.old_route_id = route.id
  );

UPDATE agent_model_route route
SET is_default = FALSE,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_route_map route_map
WHERE route_map.old_route_id = route.id
  AND route.is_default = TRUE;

UPDATE agent_model_route route
SET is_default = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
FROM (
    SELECT route_map.canonical_route_id
    FROM tmp_v234_route_map route_map
    WHERE route_map.old_is_default = TRUE
    GROUP BY route_map.canonical_route_id
) default_source
WHERE route.id = default_source.canonical_route_id
  AND route.is_default = FALSE;

UPDATE agent_instance instance
SET model_route_id = route_map.canonical_route_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_route_map route_map
WHERE instance.model_route_id = route_map.old_route_id;

UPDATE agent_completions completion
SET model_route_id = route_map.canonical_route_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_route_map route_map
WHERE completion.model_route_id = route_map.old_route_id;

UPDATE agent_run run_record
SET model_route_id = route_map.canonical_route_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_route_map route_map
WHERE run_record.model_route_id = route_map.old_route_id;

UPDATE agent_session session
SET summary_model_route_id = route_map.canonical_route_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_route_map route_map
WHERE session.summary_model_route_id = route_map.old_route_id;

UPDATE agent_input_message input_message
SET model_route_id = route_map.canonical_route_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_route_map route_map
WHERE input_message.model_route_id = route_map.old_route_id;

UPDATE agent_model_route route
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_route_map route_map
WHERE route.id = route_map.old_route_id
  AND route.delete_flag = 0;

UPDATE agent_api_key api_key
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_provider_map provider_map
WHERE api_key.provider_id = provider_map.old_provider_id
  AND api_key.delete_flag = 0;

UPDATE agent_model_provider provider
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_provider_map provider_map
WHERE provider.id = provider_map.old_provider_id
  AND provider.delete_flag = 0;

-- 2.3 Ensure every enterprise has an active shared provider and default route.
INSERT INTO agent_model_provider (
    name, base_url, api_key_id, config, status, delete_flag,
    tenant_id, created_by, updated_by, owner_scope
)
SELECT template_provider.provider_name,
       template_provider.item->>'baseUrl',
       NULL,
       CASE
           WHEN template_provider.item->>'config' ~ '^\s*[\{\[]'
               THEN (template_provider.item->>'config')::jsonb
           ELSE NULL
       END,
       'ACTIVE',
       0,
       enterprise.enterprise_id,
       'system',
       'system',
       'ENTERPRISE'
FROM tmp_v234_enterprise_tenants enterprise
CROSS JOIN tmp_v234_template_provider template_provider
WHERE NOT EXISTS (
    SELECT 1
    FROM agent_model_provider provider
    WHERE provider.tenant_id = enterprise.enterprise_id
      AND provider.owner_scope = 'ENTERPRISE'
      AND provider.delete_flag = 0
);

CREATE TEMP TABLE tmp_v234_enterprise_provider AS
SELECT enterprise.enterprise_id,
       (
           SELECT provider.id
           FROM agent_model_provider provider
           WHERE provider.tenant_id = enterprise.enterprise_id
             AND provider.owner_scope = 'ENTERPRISE'
             AND provider.delete_flag = 0
           ORDER BY (provider.name = (SELECT provider_name FROM tmp_v234_template_provider LIMIT 1)) DESC,
                    (provider.api_key_id IS NOT NULL) DESC,
                    provider.id ASC
           LIMIT 1
       ) AS provider_id
FROM tmp_v234_enterprise_tenants enterprise;

INSERT INTO agent_model_route (
    provider_id, model_name, company, weight, max_input_tokens, max_output_tokens,
    fallback_ids, status, delete_flag, tenant_id, created_by, updated_by,
    supports_attachment, completion_protocol, is_default, owner_scope
)
SELECT enterprise_provider.provider_id,
       template_route.model_name,
       COALESCE(NULLIF(template_route.item->>'company', ''), 'deepseek'),
       100,
       COALESCE((template_route.item->>'maxInputTokens')::BIGINT, 128000),
       COALESCE((template_route.item->>'maxOutputTokens')::BIGINT, 4096),
       NULL,
       'ACTIVE',
       0,
       enterprise.enterprise_id,
       'system',
       'system',
       COALESCE((template_route.item->>'supportsAttachment')::BOOLEAN, FALSE),
       'IMPLICIT_TEXT',
       TRUE,
       'ENTERPRISE'
FROM tmp_v234_enterprise_provider enterprise_provider
JOIN tmp_v234_enterprise_tenants enterprise
  ON enterprise.enterprise_id = enterprise_provider.enterprise_id
CROSS JOIN tmp_v234_template_route template_route
WHERE enterprise_provider.provider_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM agent_model_route route
      WHERE route.tenant_id = enterprise.enterprise_id
        AND route.owner_scope = 'ENTERPRISE'
        AND route.delete_flag = 0
  );

CREATE TEMP TABLE tmp_v234_enterprise_route AS
WITH ranked AS (
    SELECT route.id AS route_id,
           route.tenant_id AS enterprise_id,
           ROW_NUMBER() OVER (
               PARTITION BY route.tenant_id
               ORDER BY route.is_default DESC,
                        (route.model_name = (SELECT model_name FROM tmp_v234_template_route LIMIT 1)) DESC,
                        (provider.api_key_id IS NOT NULL) DESC,
                        route.updated_at DESC NULLS LAST,
                        route.id ASC
           ) AS rn
    FROM agent_model_route route
    JOIN agent_model_provider provider
      ON provider.id = route.provider_id
     AND provider.delete_flag = 0
     AND provider.owner_scope = 'ENTERPRISE'
     AND provider.tenant_id = route.tenant_id
    JOIN tmp_v234_enterprise_tenants enterprise
      ON enterprise.enterprise_id = route.tenant_id
    WHERE route.delete_flag = 0
      AND route.owner_scope = 'ENTERPRISE'
)
SELECT enterprise_id, route_id
FROM ranked
WHERE rn = 1;

UPDATE agent_model_route route
SET is_default = FALSE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE route.delete_flag = 0
  AND route.owner_scope = 'ENTERPRISE'
  AND route.is_default = TRUE
  AND NOT EXISTS (
      SELECT 1 FROM tmp_v234_enterprise_route enterprise_route
      WHERE enterprise_route.route_id = route.id
  );

UPDATE agent_model_route route
SET is_default = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_enterprise_route enterprise_route
WHERE route.id = enterprise_route.route_id
  AND route.is_default = FALSE;

-- Clean provider active API key pointers that no longer reference an active
-- key belonging to the same provider.
UPDATE agent_model_provider provider
SET api_key_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE provider.api_key_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM agent_api_key api_key
      WHERE api_key.id = provider.api_key_id
        AND api_key.provider_id = provider.id
        AND api_key.delete_flag = 0
  );

-- ------------------------------------------------------------
-- 3. Instances: enterprise canonical routers and personal router merge
-- ------------------------------------------------------------
-- Personal GROUP_ROUTER / PROJECT_ROUTER are not preserved: archive them
-- first so legacy per-tenant router uniqueness does not block enterprise
-- canonical routers.
CREATE TEMP TABLE tmp_v234_personal_routers AS
SELECT instance.id AS old_instance_id,
       instance.instance_role,
       scope.enterprise_root_id,
       scope.tenant_kind
FROM agent_instance instance
JOIN tmp_v234_tenant_scope scope
  ON scope.tenant_id = instance.tenant_id
WHERE instance.delete_flag = 0
  AND instance.owner_scope = 'USER'
  AND instance.instance_role IN ('GROUP_ROUTER', 'PROJECT_ROUTER');

UPDATE agent_instance instance
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_personal_routers personal_router
WHERE instance.id = personal_router.old_instance_id;

-- Deduplicate active shared routers before moving organization routers
-- onto the enterprise root tenant (legacy unique index is per tenant).
CREATE TEMP TABLE tmp_v234_instance_router_rank AS
SELECT instance.id,
       instance.instance_role,
       scope.enterprise_root_id,
       ROW_NUMBER() OVER (
           PARTITION BY scope.enterprise_root_id, instance.instance_role
           ORDER BY CASE
                        WHEN instance.owner_scope = 'ENTERPRISE'
                             AND instance.tenant_id = scope.enterprise_root_id THEN 0
                        ELSE 1
                    END,
                    instance.id ASC
       ) AS rn
FROM agent_instance instance
JOIN tmp_v234_tenant_scope scope
  ON scope.tenant_id = instance.tenant_id
WHERE instance.delete_flag = 0
  AND instance.owner_scope IN ('ENTERPRISE', 'TENANT', 'ORGANIZATION')
  AND instance.instance_role IN ('GROUP_ROUTER', 'PROJECT_ROUTER')
  AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION');

CREATE TEMP TABLE tmp_v234_instance_map AS
SELECT duplicate_instance.id AS old_instance_id,
       canonical_instance.id AS canonical_instance_id,
       'shared_duplicate'::TEXT AS source_kind
FROM tmp_v234_instance_router_rank duplicate_instance
JOIN tmp_v234_instance_router_rank canonical_instance
  ON canonical_instance.rn = 1
 AND canonical_instance.enterprise_root_id = duplicate_instance.enterprise_root_id
 AND canonical_instance.instance_role = duplicate_instance.instance_role
WHERE duplicate_instance.rn > 1;

UPDATE agent_instance instance
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE instance_map.old_instance_id = instance.id
  AND instance.delete_flag = 0;

-- Move legacy shared instances to the enterprise root.
UPDATE agent_instance instance
SET owner_scope = 'ENTERPRISE',
    tenant_id = scope.enterprise_root_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_tenant_scope scope
WHERE instance.tenant_id = scope.tenant_id
  AND instance.owner_scope IN ('TENANT', 'ORGANIZATION')
  AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION');

UPDATE agent_instance instance
SET owner_scope = 'PLATFORM',
    delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE instance.owner_scope IN ('TENANT', 'ORGANIZATION')
   OR instance.owner_scope IS NULL
   OR instance.owner_scope NOT IN ('USER', 'ENTERPRISE', 'PLATFORM');

UPDATE agent_instance instance
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE instance.owner_scope = 'PLATFORM'
  AND instance.delete_flag = 0;

-- Ensure every enterprise has canonical GROUP_ROUTER and PROJECT_ROUTER.
INSERT INTO agent_instance (
    name, description, system_prompt, model_route_id, status, delete_flag,
    tenant_id, created_by, updated_by, business_type,
    allow_console_session, allow_widget_session, completion_protocol,
    instance_role, owner_scope
)
SELECT template_instance.instance_name,
       template_instance.description,
       template_instance.system_prompt,
       enterprise_route.route_id,
       'ENABLED',
       0,
       enterprise.enterprise_id,
       'system',
       'system',
       template_instance.business_type,
       template_instance.allow_console_session,
       template_instance.allow_widget_session,
       'IMPLICIT_TEXT',
       template_instance.instance_role,
       'ENTERPRISE'
FROM tmp_v234_enterprise_tenants enterprise
JOIN tmp_v234_enterprise_route enterprise_route
  ON enterprise_route.enterprise_id = enterprise.enterprise_id
CROSS JOIN tmp_v234_template_instances template_instance
WHERE template_instance.instance_role IN ('GROUP_ROUTER', 'PROJECT_ROUTER')
  AND NOT EXISTS (
      SELECT 1
      FROM agent_instance instance
      WHERE instance.tenant_id = enterprise.enterprise_id
        AND instance.owner_scope = 'ENTERPRISE'
        AND instance.delete_flag = 0
        AND instance.instance_role = template_instance.instance_role
  );

-- Map personal routers to the enterprise canonical router.
INSERT INTO tmp_v234_instance_map (old_instance_id, canonical_instance_id, source_kind)
SELECT personal_router.old_instance_id,
       canonical_instance.id,
       'personal_router'
FROM tmp_v234_personal_routers personal_router
JOIN tmp_v234_enterprise_tenants enterprise
  ON enterprise.enterprise_id = personal_router.enterprise_root_id
JOIN agent_instance canonical_instance
  ON canonical_instance.tenant_id = personal_router.enterprise_root_id
 AND canonical_instance.owner_scope = 'ENTERPRISE'
 AND canonical_instance.delete_flag = 0
 AND canonical_instance.instance_role = personal_router.instance_role
WHERE NOT EXISTS (
    SELECT 1 FROM tmp_v234_instance_map existing_map
    WHERE existing_map.old_instance_id = personal_router.old_instance_id
);

-- Remap active instance capability bindings where possible and archive
-- the rest (personal capabilities are never promoted to enterprise scope).
UPDATE agent_instance_capability binding
SET instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE binding.instance_id = instance_map.old_instance_id
  AND binding.delete_flag = 0
  AND instance_map.source_kind = 'shared_duplicate'
  AND NOT EXISTS (
      SELECT 1
      FROM agent_instance_capability existing_binding
      WHERE existing_binding.instance_id = instance_map.canonical_instance_id
        AND existing_binding.delete_flag = 0
        AND existing_binding.capability_type = binding.capability_type
        AND existing_binding.capability_id = binding.capability_id
        AND existing_binding.capability_key = binding.capability_key
  );

UPDATE agent_instance_capability binding
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE binding.instance_id = instance_map.old_instance_id
  AND binding.delete_flag = 0;

UPDATE agent_session session
SET agent_instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE session.agent_instance_id = instance_map.old_instance_id
  AND session.delete_flag = 0;

UPDATE agent_task task
SET instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE task.instance_id = instance_map.old_instance_id
  AND task.delete_flag = 0;

UPDATE agent_task_automation automation
SET instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE automation.instance_id = instance_map.old_instance_id
  AND automation.delete_flag = 0;

UPDATE biz_application_instance binding
SET instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE binding.instance_id = instance_map.old_instance_id
  AND binding.delete_flag = FALSE;

UPDATE biz_application_instance binding
SET template_instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE binding.template_instance_id = instance_map.old_instance_id
  AND binding.delete_flag = FALSE;

UPDATE sys_tenant tenant
SET current_instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE tenant.current_instance_id = instance_map.old_instance_id
  AND tenant.delete_flag = 0;

UPDATE agent_document document
SET instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE document.instance_id = instance_map.old_instance_id
  AND document.delete_flag = 0;

UPDATE agent_document_folder folder
SET instance_id = instance_map.canonical_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE folder.instance_id = instance_map.old_instance_id
  AND folder.delete_flag = FALSE;

UPDATE agent_super_agent super_agent
SET router_instance_id = CASE
        WHEN super_agent.router_instance_id = instance_map.old_instance_id
            THEN instance_map.canonical_instance_id
        ELSE super_agent.router_instance_id
    END,
    worker_instance_id = CASE
        WHEN super_agent.worker_instance_id = instance_map.old_instance_id
            THEN instance_map.canonical_instance_id
        ELSE super_agent.worker_instance_id
    END,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_instance_map instance_map
WHERE super_agent.delete_flag = FALSE
  AND (super_agent.router_instance_id = instance_map.old_instance_id
       OR super_agent.worker_instance_id = instance_map.old_instance_id);

-- Refresh the canonical enterprise instance lookup.
CREATE TEMP TABLE tmp_v234_enterprise_instance AS
SELECT enterprise.enterprise_id,
       (
           SELECT instance.id
           FROM agent_instance instance
           WHERE instance.tenant_id = enterprise.enterprise_id
             AND instance.owner_scope = 'ENTERPRISE'
             AND instance.delete_flag = 0
             AND instance.instance_role = 'GROUP_ROUTER'
           ORDER BY instance.id ASC
           LIMIT 1
       ) AS group_instance_id,
       (
           SELECT instance.id
           FROM agent_instance instance
           WHERE instance.tenant_id = enterprise.enterprise_id
             AND instance.owner_scope = 'ENTERPRISE'
             AND instance.delete_flag = 0
             AND instance.instance_role = 'PROJECT_ROUTER'
           ORDER BY instance.id ASC
           LIMIT 1
       ) AS project_instance_id
FROM tmp_v234_enterprise_tenants enterprise;

-- Enterprise instances must use an active enterprise route of their root.
UPDATE agent_instance instance
SET model_route_id = enterprise_route.route_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_enterprise_route enterprise_route
WHERE instance.delete_flag = 0
  AND instance.owner_scope = 'ENTERPRISE'
  AND instance.tenant_id = enterprise_route.enterprise_id
  AND (
      instance.model_route_id IS NULL
      OR NOT EXISTS (
          SELECT 1
          FROM agent_model_route route
          WHERE route.id = instance.model_route_id
            AND route.delete_flag = 0
            AND route.owner_scope = 'ENTERPRISE'
            AND route.tenant_id = instance.tenant_id
      )
  );

-- Personal instances must use their own personal route, otherwise fall back
-- to their personal default route or no route.
CREATE TEMP TABLE tmp_v234_user_default_route AS
SELECT DISTINCT ON (route.tenant_id, route.created_by)
       route.tenant_id,
       route.created_by,
       route.id AS route_id
FROM agent_model_route route
WHERE route.delete_flag = 0
  AND route.owner_scope = 'USER'
  AND route.is_default = TRUE
  AND route.created_by IS NOT NULL
ORDER BY route.tenant_id, route.created_by, route.id ASC;

UPDATE agent_instance instance
SET model_route_id = user_default.route_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_user_default_route user_default
WHERE instance.delete_flag = 0
  AND instance.owner_scope = 'USER'
  AND instance.tenant_id = user_default.tenant_id
  AND instance.created_by = user_default.created_by
  AND (
      instance.model_route_id IS NULL
      OR NOT EXISTS (
          SELECT 1
          FROM agent_model_route route
          WHERE route.id = instance.model_route_id
            AND route.delete_flag = 0
            AND route.owner_scope = 'USER'
            AND route.tenant_id = instance.tenant_id
            AND route.created_by = instance.created_by
      )
  );

UPDATE agent_instance instance
SET model_route_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE instance.delete_flag = 0
  AND instance.owner_scope = 'USER'
  AND instance.model_route_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM agent_model_route route
      WHERE route.id = instance.model_route_id
        AND route.delete_flag = 0
        AND route.owner_scope = 'USER'
        AND route.tenant_id = instance.tenant_id
        AND route.created_by = instance.created_by
  );

-- Move current_instance_id of every non-platform tenant to the canonical
-- enterprise GROUP_ROUTER.
UPDATE sys_tenant tenant
SET current_instance_id = enterprise_instance.group_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_tenant_scope scope
JOIN tmp_v234_enterprise_instance enterprise_instance
  ON enterprise_instance.enterprise_id = scope.enterprise_root_id
WHERE tenant.id = scope.tenant_id
  AND tenant.delete_flag = 0
  AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION')
  AND enterprise_instance.group_instance_id IS NOT NULL
  AND tenant.current_instance_id IS DISTINCT FROM enterprise_instance.group_instance_id;

UPDATE sys_tenant tenant
SET current_instance_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE tenant.delete_flag = 0
  AND tenant.tenant_kind = 'PLATFORM'
  AND tenant.current_instance_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM agent_instance instance
      WHERE instance.id = tenant.current_instance_id
        AND instance.delete_flag = 0
  );

-- ------------------------------------------------------------
-- 4. Completions canonicalization and default completion provisioning
-- ------------------------------------------------------------
CREATE TEMP TABLE tmp_v234_completion_candidates AS
SELECT completion.id,
       completion.business_type,
       completion.tenant_id AS original_tenant_id,
       scope.enterprise_root_id,
       (completion.tenant_id = scope.enterprise_root_id) AS at_root,
       (completion.active_prompt_id IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM agent_completions_prompt prompt
            WHERE prompt.id = completion.active_prompt_id
              AND prompt.completions_id = completion.id
              AND prompt.delete_flag = 0
              AND (COALESCE(prompt.prompt_user, '') <> ''
                   OR COALESCE(prompt.prompt_system, '') <> '')
        )) AS prompt_complete,
       (completion.model_route_id IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM agent_model_route route
            WHERE route.id = completion.model_route_id
              AND route.delete_flag = 0
        )) AS route_complete,
       (completion.model_route_id IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM agent_model_route route
            WHERE route.id = completion.model_route_id
              AND route.delete_flag = 0
              AND route.owner_scope = 'ENTERPRISE'
              AND route.tenant_id = scope.enterprise_root_id
        )) AS enterprise_route_complete,
       completion.updated_at
FROM agent_completions completion
JOIN tmp_v234_tenant_scope scope
  ON scope.tenant_id = completion.tenant_id
WHERE completion.delete_flag = 0
  AND completion.business_type IS NOT NULL
  AND btrim(completion.business_type) <> ''
  AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION')
  AND EXISTS (
      SELECT 1 FROM tmp_v234_enterprise_tenants enterprise
      WHERE enterprise.enterprise_id = scope.enterprise_root_id
  );

CREATE TEMP TABLE tmp_v234_completion_canonical AS
WITH ranked AS (
    SELECT candidate.*,
           ROW_NUMBER() OVER (
               PARTITION BY candidate.enterprise_root_id, candidate.business_type
               ORDER BY candidate.at_root DESC,
                        candidate.prompt_complete DESC,
                        candidate.route_complete DESC,
                        candidate.enterprise_route_complete DESC,
                        candidate.updated_at DESC NULLS LAST,
                        candidate.id ASC
           ) AS rn
    FROM tmp_v234_completion_candidates candidate
)
SELECT business_type,
       enterprise_root_id,
       id AS completion_id
FROM ranked
WHERE rn = 1;

CREATE TEMP TABLE tmp_v234_completion_map AS
SELECT completion.id AS old_completion_id,
       canonical_completion.completion_id AS canonical_completion_id
FROM agent_completions completion
JOIN tmp_v234_tenant_scope scope
  ON scope.tenant_id = completion.tenant_id
JOIN tmp_v234_completion_canonical canonical_completion
  ON canonical_completion.enterprise_root_id = scope.enterprise_root_id
 AND canonical_completion.business_type = completion.business_type
WHERE completion.business_type IS NOT NULL
  AND btrim(completion.business_type) <> ''
  AND completion.id <> canonical_completion.completion_id
  AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION');

UPDATE agent_completions completion
SET owner_scope = 'ENTERPRISE',
    tenant_id = canonical_completion.enterprise_root_id,
    model_route_id = CASE
        WHEN EXISTS (
            SELECT 1
            FROM agent_model_route route
            WHERE route.id = completion.model_route_id
              AND route.delete_flag = 0
              AND route.owner_scope = 'ENTERPRISE'
              AND route.tenant_id = canonical_completion.enterprise_root_id
        ) THEN completion.model_route_id
        ELSE enterprise_route.route_id
    END,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_completion_canonical canonical_completion
JOIN tmp_v234_enterprise_route enterprise_route
  ON enterprise_route.enterprise_id = canonical_completion.enterprise_root_id
WHERE completion.id = canonical_completion.completion_id;

-- Archive every active completion that is not canonical (duplicates,
-- empty business_type, non-enterprise roots).
UPDATE agent_completions completion
SET delete_flag = 1,
    owner_scope = 'ENTERPRISE',
    updated_at = NOW(),
    updated_by = 'system'
WHERE completion.delete_flag = 0
  AND NOT EXISTS (
      SELECT 1
      FROM tmp_v234_completion_canonical canonical_completion
      WHERE canonical_completion.completion_id = completion.id
  );

UPDATE agent_completions completion
SET owner_scope = 'ENTERPRISE'
WHERE completion.owner_scope IS DISTINCT FROM 'ENTERPRISE';

-- Archive prompts belonging to archived completions.
UPDATE agent_completions_prompt prompt
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM agent_completions completion
WHERE prompt.completions_id = completion.id
  AND completion.delete_flag <> 0
  AND prompt.delete_flag = 0;

-- Align active prompt tenant with its active completion.
UPDATE agent_completions_prompt prompt
SET tenant_id = completion.tenant_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM agent_completions completion
WHERE prompt.completions_id = completion.id
  AND completion.delete_flag = 0
  AND prompt.delete_flag = 0
  AND prompt.tenant_id IS DISTINCT FROM completion.tenant_id;

-- Provision missing enterprise default Completions from the template.
INSERT INTO agent_completions (
    name, description, model_route_id, active_prompt_id,
    input_schema, output_schema, config, status, delete_flag,
    tenant_id, created_by, updated_by, remark, business_type, owner_scope
)
SELECT template_completion.name,
       template_completion.description,
       COALESCE(route_match.route_id, enterprise_route.route_id),
       NULL,
       CASE
           WHEN template_completion.input_schema IS NOT NULL
               THEN template_completion.input_schema::jsonb
           ELSE NULL
       END,
       CASE
           WHEN template_completion.output_schema IS NOT NULL
               THEN template_completion.output_schema::jsonb
           ELSE NULL
       END,
       CASE
           WHEN template_completion.config IS NOT NULL
               THEN template_completion.config::jsonb
           ELSE NULL
       END,
       'ACTIVE',
       0,
       enterprise.enterprise_id,
       'system',
       'system',
       template_completion.remark,
       template_completion.business_type,
       'ENTERPRISE'
FROM tmp_v234_enterprise_tenants enterprise
JOIN tmp_v234_enterprise_route enterprise_route
  ON enterprise_route.enterprise_id = enterprise.enterprise_id
CROSS JOIN tmp_v234_template_completions template_completion
LEFT JOIN LATERAL (
    SELECT route.id AS route_id
    FROM agent_model_route route
    WHERE route.delete_flag = 0
      AND route.owner_scope = 'ENTERPRISE'
      AND route.tenant_id = enterprise.enterprise_id
      AND route.model_name = template_completion.route_model_name
    ORDER BY route.id ASC
    LIMIT 1
) route_match ON TRUE
WHERE NOT EXISTS (
    SELECT 1
    FROM agent_completions completion
    WHERE completion.tenant_id = enterprise.enterprise_id
      AND completion.owner_scope = 'ENTERPRISE'
      AND completion.delete_flag = 0
      AND completion.business_type = template_completion.business_type
);

-- Insert template prompt for active completions without an active prompt.
INSERT INTO agent_completions_prompt (
    completions_id, version, prompt_system, prompt_user, status, delete_flag,
    tenant_id, created_by, updated_by, created_at, updated_at
)
SELECT completion.id,
       1,
       template_completion.prompt_system,
       COALESCE(NULLIF(template_completion.prompt_user, ''), '{{input}}'),
       'ACTIVE',
       0,
       completion.tenant_id,
       'system',
       'system',
       NOW(),
       NOW()
FROM agent_completions completion
JOIN tmp_v234_template_completions template_completion
  ON template_completion.business_type = completion.business_type
WHERE completion.delete_flag = 0
  AND completion.owner_scope = 'ENTERPRISE'
  AND NOT EXISTS (
      SELECT 1
      FROM agent_completions_prompt prompt
      WHERE prompt.completions_id = completion.id
        AND prompt.delete_flag = 0
        AND prompt.tenant_id = completion.tenant_id
  );

-- Ensure canonical completions point to an active prompt belonging to them.
UPDATE agent_completions completion
SET active_prompt_id = chosen.prompt_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM (
    SELECT DISTINCT ON (prompt.completions_id)
           prompt.completions_id,
           prompt.id AS prompt_id
    FROM agent_completions_prompt prompt
    JOIN agent_completions completion
      ON completion.id = prompt.completions_id
     AND completion.delete_flag = 0
     AND completion.owner_scope = 'ENTERPRISE'
    WHERE prompt.delete_flag = 0
    ORDER BY prompt.completions_id,
             (COALESCE(prompt.prompt_user, '') <> ''
              OR COALESCE(prompt.prompt_system, '') <> '') DESC,
             prompt.version DESC,
             prompt.id DESC
) chosen
WHERE completion.id = chosen.completions_id
  AND (completion.active_prompt_id IS NULL
       OR NOT EXISTS (
           SELECT 1
           FROM agent_completions_prompt active_prompt
           WHERE active_prompt.id = completion.active_prompt_id
             AND active_prompt.completions_id = completion.id
             AND active_prompt.delete_flag = 0
       ));

-- Backfill caller tenant before remapping call completion references.
UPDATE agent_completions_call call_record
SET caller_tenant_id = COALESCE(
        CASE
            WHEN call_record.caller_tenant_id IS NOT NULL
             AND EXISTS (
                 SELECT 1 FROM sys_tenant tenant
                 WHERE tenant.id = call_record.caller_tenant_id
                   AND tenant.delete_flag = 0
             ) THEN call_record.caller_tenant_id
        END,
        CASE
            WHEN call_record.tenant_id IS NOT NULL
             AND call_record.tenant_id <> 0
             AND EXISTS (
                 SELECT 1 FROM sys_tenant tenant
                 WHERE tenant.id = call_record.tenant_id
                   AND tenant.delete_flag = 0
             ) THEN call_record.tenant_id
        END,
        (
            SELECT scope.enterprise_root_id
            FROM agent_completions completion
            JOIN tmp_v234_tenant_scope scope
              ON scope.tenant_id = completion.tenant_id
            WHERE completion.id = call_record.completions_id
        ),
        (
            SELECT tenant.id
            FROM sys_tenant tenant
            WHERE tenant.tenant_kind = 'PLATFORM'
              AND tenant.delete_flag = 0
            ORDER BY tenant.id ASC
            LIMIT 1
        ),
        (
            SELECT tenant.id
            FROM sys_tenant tenant
            WHERE tenant.delete_flag = 0
            ORDER BY tenant.id ASC
            LIMIT 1
        ),
        call_record.tenant_id
    ),
    updated_at = NOW(),
    updated_by = 'system'
WHERE call_record.caller_tenant_id IS NULL
   OR NOT EXISTS (
       SELECT 1 FROM sys_tenant tenant
       WHERE tenant.id = call_record.caller_tenant_id
         AND tenant.delete_flag = 0
   );

UPDATE agent_completions_call call_record
SET completions_id = completion_map.canonical_completion_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_completion_map completion_map
WHERE call_record.completions_id = completion_map.old_completion_id
  AND call_record.completions_id <> completion_map.canonical_completion_id;

-- ------------------------------------------------------------
-- 4.1 Conservative cleanup of legacy personal template copies that are
--     identical to enterprise canonical resources and have no keys,
--     custom content or active references.
-- ------------------------------------------------------------
UPDATE agent_instance instance
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE instance.delete_flag = 0
  AND instance.owner_scope = 'USER'
  AND EXISTS (
      SELECT 1
      FROM tmp_v234_tenant_scope scope
      JOIN agent_instance enterprise_instance
        ON enterprise_instance.delete_flag = 0
       AND enterprise_instance.owner_scope = 'ENTERPRISE'
       AND enterprise_instance.tenant_id = scope.enterprise_root_id
      WHERE scope.tenant_id = instance.tenant_id
        AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION')
        AND enterprise_instance.name = instance.name
        AND enterprise_instance.instance_role = instance.instance_role
        AND enterprise_instance.business_type IS NOT DISTINCT FROM instance.business_type
        AND enterprise_instance.system_prompt IS NOT DISTINCT FROM instance.system_prompt
        AND enterprise_instance.description IS NOT DISTINCT FROM instance.description
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_session session
      WHERE session.delete_flag = 0 AND session.agent_instance_id = instance.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_task task
      WHERE task.delete_flag = 0 AND task.instance_id = instance.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_task_automation automation
      WHERE automation.delete_flag = 0 AND automation.instance_id = instance.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM biz_application_instance binding
      WHERE binding.delete_flag = FALSE
        AND (binding.instance_id = instance.id OR binding.template_instance_id = instance.id)
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_super_agent super_agent
      WHERE super_agent.delete_flag = FALSE
        AND (super_agent.router_instance_id = instance.id
             OR super_agent.worker_instance_id = instance.id)
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_document document
      WHERE document.delete_flag = 0 AND document.instance_id = instance.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_document_folder folder
      WHERE folder.delete_flag = FALSE AND folder.instance_id = instance.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_instance_capability binding
      WHERE binding.delete_flag = 0 AND binding.instance_id = instance.id
  );

CREATE TEMP TABLE tmp_v234_cleanup_user_routes AS
SELECT route.id AS route_id
FROM agent_model_route route
JOIN agent_model_provider user_provider
  ON user_provider.id = route.provider_id
 AND user_provider.owner_scope = 'USER'
 AND user_provider.delete_flag = 0
JOIN tmp_v234_tenant_scope scope
  ON scope.tenant_id = route.tenant_id
 AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION')
JOIN agent_model_route enterprise_route
  ON enterprise_route.delete_flag = 0
 AND enterprise_route.owner_scope = 'ENTERPRISE'
 AND enterprise_route.tenant_id = scope.enterprise_root_id
 AND enterprise_route.model_name = route.model_name
 AND enterprise_route.company IS NOT DISTINCT FROM route.company
 AND enterprise_route.max_input_tokens IS NOT DISTINCT FROM route.max_input_tokens
 AND enterprise_route.max_output_tokens IS NOT DISTINCT FROM route.max_output_tokens
JOIN agent_model_provider enterprise_provider
  ON enterprise_provider.id = enterprise_route.provider_id
 AND enterprise_provider.delete_flag = 0
 AND enterprise_provider.owner_scope = 'ENTERPRISE'
 AND enterprise_provider.tenant_id = scope.enterprise_root_id
 AND enterprise_provider.name = user_provider.name
 AND enterprise_provider.base_url IS NOT DISTINCT FROM user_provider.base_url
 AND enterprise_provider.config IS NOT DISTINCT FROM user_provider.config
WHERE route.delete_flag = 0
  AND route.owner_scope = 'USER'
  AND user_provider.api_key_id IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_api_key api_key
      WHERE api_key.provider_id = user_provider.id AND api_key.delete_flag = 0
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_instance instance
      WHERE instance.delete_flag = 0 AND instance.model_route_id = route.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_completions completion
      WHERE completion.delete_flag = 0 AND completion.model_route_id = route.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_run run_record
      WHERE run_record.delete_flag = 0 AND run_record.model_route_id = route.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_session session
      WHERE session.delete_flag = 0 AND session.summary_model_route_id = route.id
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_input_message input_message
      WHERE input_message.delete_flag = FALSE AND input_message.model_route_id = route.id
  );

UPDATE agent_model_route route
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_cleanup_user_routes cleanup_route
WHERE route.id = cleanup_route.route_id;

UPDATE agent_model_provider user_provider
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE user_provider.delete_flag = 0
  AND user_provider.owner_scope = 'USER'
  AND user_provider.api_key_id IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_api_key api_key
      WHERE api_key.provider_id = user_provider.id AND api_key.delete_flag = 0
  )
  AND NOT EXISTS (
      SELECT 1 FROM agent_model_route route
      WHERE route.provider_id = user_provider.id AND route.delete_flag = 0
  )
  AND EXISTS (
      SELECT 1
      FROM tmp_v234_tenant_scope scope
      JOIN agent_model_provider enterprise_provider
        ON enterprise_provider.delete_flag = 0
       AND enterprise_provider.owner_scope = 'ENTERPRISE'
       AND enterprise_provider.tenant_id = scope.enterprise_root_id
      WHERE scope.tenant_id = user_provider.tenant_id
        AND scope.tenant_kind IN ('ENTERPRISE', 'ORGANIZATION')
        AND enterprise_provider.name = user_provider.name
        AND enterprise_provider.base_url IS NOT DISTINCT FROM user_provider.base_url
        AND enterprise_provider.config IS NOT DISTINCT FROM user_provider.config
  );

-- ------------------------------------------------------------
-- 5. Applications, Projects, Documents
-- ------------------------------------------------------------
-- 5.1 Applications: scope repair and legacy visibility alignment.
UPDATE biz_application application
SET owner_scope = CASE
        WHEN to_jsonb(application)->>'visibility' = 'PRIVATE' THEN 'USER'
        WHEN application.tenant_id IS NULL OR application.tenant_id = 0 THEN 'PLATFORM'
        ELSE COALESCE((
            SELECT CASE tenant.tenant_kind
                       WHEN 'PLATFORM' THEN 'PLATFORM'
                       WHEN 'ENTERPRISE' THEN 'ENTERPRISE'
                       WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
                       ELSE 'ENTERPRISE'
                   END
            FROM sys_tenant tenant
            WHERE tenant.id = application.tenant_id
        ), 'ENTERPRISE')
    END,
    updated_at = NOW(),
    updated_by = 'system'
WHERE application.owner_scope IS NULL
   OR application.owner_scope NOT IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION', 'USER');

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns col
        WHERE col.table_schema = current_schema()
          AND col.table_name = 'biz_application'
          AND col.column_name = 'visibility'
    ) THEN
        EXECUTE $sql$
            UPDATE biz_application application
            SET visibility = CASE
                    WHEN application.owner_scope = 'USER' THEN 'PRIVATE'
                    ELSE 'TENANT'
                END,
                updated_at = NOW(),
                updated_by = 'system'
            WHERE application.visibility IS DISTINCT FROM
                  CASE
                      WHEN application.owner_scope = 'USER' THEN 'PRIVATE'
                      ELSE 'TENANT'
                  END
        $sql$;
    END IF;
END
$$;

UPDATE biz_application application
SET owner_user_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE application.owner_scope <> 'USER'
  AND application.owner_user_id IS NOT NULL;

UPDATE biz_application application
SET owner_user_id = app_user.id,
    updated_at = NOW(),
    updated_by = 'system'
FROM agent_user app_user
WHERE application.owner_scope = 'USER'
  AND (application.owner_user_id IS NULL OR application.owner_user_id = 0)
  AND application.created_by = app_user.username
  AND app_user.delete_flag = 0;

-- Rename duplicate active app_key values across tenants before the global
-- unique index is created in V235.
CREATE TEMP TABLE tmp_v234_app_key_renames AS
WITH ranked AS (
    SELECT application.id,
           application.app_key,
           ROW_NUMBER() OVER (
               PARTITION BY application.app_key
               ORDER BY CASE
                            WHEN application.owner_scope = 'PLATFORM'
                                 OR application.tenant_id IS NULL
                                 OR application.tenant_id = 0 THEN 0
                            ELSE 1
                        END,
                        application.created_at ASC NULLS LAST,
                        application.id ASC
           ) AS rn
    FROM biz_application application
    WHERE application.delete_flag = FALSE
)
SELECT id,
       left(app_key, 24) || '-migrated-' || id::text AS new_app_key
FROM ranked
WHERE rn > 1;

UPDATE biz_application application
SET app_key = renamed.new_app_key,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_app_key_renames renamed
WHERE application.id = renamed.id;

-- Align application children ownership with the parent application.
UPDATE biz_application_scene scene
SET tenant_id = application.tenant_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM biz_application application
WHERE scene.application_id = application.id
  AND scene.tenant_id IS DISTINCT FROM application.tenant_id;

UPDATE biz_application_instance binding
SET tenant_id = application.tenant_id,
    owner_scope = application.owner_scope,
    owner_user_id = CASE
        WHEN application.owner_scope = 'USER' THEN application.owner_user_id
        ELSE NULL
    END,
    updated_at = NOW(),
    updated_by = 'system'
FROM biz_application application
WHERE binding.application_id = application.id
  AND (binding.tenant_id IS DISTINCT FROM application.tenant_id
       OR binding.owner_scope IS DISTINCT FROM application.owner_scope
       OR binding.owner_user_id IS DISTINCT FROM
          CASE WHEN application.owner_scope = 'USER' THEN application.owner_user_id ELSE NULL END);

-- Remove invalid active application children and bindings.
UPDATE biz_application_scene scene
SET delete_flag = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE scene.delete_flag = FALSE
  AND NOT EXISTS (
      SELECT 1
      FROM biz_application application
      WHERE application.id = scene.application_id
        AND application.delete_flag = FALSE
  );

UPDATE biz_application_member member
SET delete_flag = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE member.delete_flag = FALSE
  AND (
      NOT EXISTS (
          SELECT 1
          FROM biz_application application
          WHERE application.id = member.application_id
            AND application.delete_flag = FALSE
      )
      OR NOT EXISTS (
          SELECT 1
          FROM agent_user app_user
          WHERE app_user.id = member.user_id
            AND app_user.delete_flag = 0
      )
  );

UPDATE biz_application_grant grant_record
SET delete_flag = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE grant_record.delete_flag = FALSE
  AND (
      NOT EXISTS (
          SELECT 1
          FROM biz_application application
          WHERE application.id = grant_record.application_id
            AND application.delete_flag = FALSE
      )
      OR NOT EXISTS (
          SELECT 1
          FROM agent_user app_user
          WHERE app_user.id = grant_record.grantee_user_id
            AND app_user.delete_flag = 0
      )
      OR (grant_record.scene_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1
              FROM biz_application_scene scene
              WHERE scene.id = grant_record.scene_id
                AND scene.delete_flag = FALSE
                AND scene.application_id = grant_record.application_id
          ))
  );

UPDATE biz_application_run run_record
SET delete_flag = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE run_record.delete_flag = FALSE
  AND (
      NOT EXISTS (
          SELECT 1
          FROM biz_application application
          WHERE application.id = run_record.application_id
            AND application.delete_flag = FALSE
      )
      OR NOT EXISTS (
          SELECT 1
          FROM biz_application_scene scene
          WHERE scene.id = run_record.scene_id
            AND scene.delete_flag = FALSE
            AND scene.application_id = run_record.application_id
      )
  );

UPDATE biz_application_instance binding
SET delete_flag = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE binding.delete_flag = FALSE
  AND (
      NOT EXISTS (
          SELECT 1
          FROM biz_application application
          WHERE application.id = binding.application_id
            AND application.delete_flag = FALSE
      )
      OR NOT EXISTS (
          SELECT 1
          FROM biz_application_scene scene
          WHERE scene.id = binding.scene_id
            AND scene.delete_flag = FALSE
            AND scene.application_id = binding.application_id
      )
      OR NOT EXISTS (
          SELECT 1
          FROM agent_instance instance
          WHERE instance.id = binding.instance_id
            AND instance.delete_flag = 0
      )
      OR EXISTS (
          SELECT 1
          FROM biz_application application
          JOIN agent_instance instance
            ON instance.id = binding.instance_id
          WHERE application.id = binding.application_id
            AND application.delete_flag = FALSE
            AND instance.delete_flag = 0
            AND (
                (application.owner_scope <> 'USER' AND instance.owner_scope = 'USER')
                OR (application.owner_scope = 'USER' AND instance.owner_scope = 'USER'
                    AND COALESCE(
                            application.owner_user_id,
                            (SELECT app_user.id
                             FROM agent_user app_user
                             WHERE app_user.username = application.created_by
                             LIMIT 1)
                        ) IS DISTINCT FROM (
                            SELECT instance_user.id
                            FROM agent_user instance_user
                            WHERE instance_user.username = instance.created_by
                            LIMIT 1
                        ))
                OR (application.owner_scope <> 'USER' AND instance.owner_scope <> 'USER'
                    AND application.owner_scope <> instance.owner_scope
                    AND NOT (application.owner_scope = 'ORGANIZATION'
                             AND instance.owner_scope = 'ENTERPRISE'))
            )
      )
  );

-- 5.2 Projects.
UPDATE pm_project project
SET owner_scope = CASE
        WHEN project.visibility = 'PRIVATE' THEN 'USER'
        WHEN project.tenant_id IS NULL OR project.tenant_id = 0 THEN 'PLATFORM'
        ELSE COALESCE((
            SELECT CASE tenant.tenant_kind
                       WHEN 'PLATFORM' THEN 'PLATFORM'
                       WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
                       ELSE 'ENTERPRISE'
                   END
            FROM sys_tenant tenant
            WHERE tenant.id = project.tenant_id
        ), 'ENTERPRISE')
    END,
    updated_at = NOW(),
    updated_by = 'system'
WHERE project.owner_scope IS NULL
   OR project.owner_scope NOT IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION', 'USER');

UPDATE pm_project project
SET visibility = CASE WHEN project.owner_scope = 'USER' THEN 'PRIVATE' ELSE 'TENANT' END,
    updated_at = NOW(),
    updated_by = 'system'
WHERE project.visibility IS DISTINCT FROM
      CASE WHEN project.owner_scope = 'USER' THEN 'PRIVATE' ELSE 'TENANT' END;

UPDATE pm_project_assistant_config config
SET delete_flag = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE config.delete_flag = FALSE
  AND NOT EXISTS (
      SELECT 1 FROM pm_project project
      WHERE project.id = config.project_id
        AND project.delete_flag = FALSE
  );

UPDATE pm_project_member member
SET delete_flag = TRUE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE member.delete_flag = FALSE
  AND (
      NOT EXISTS (
          SELECT 1 FROM pm_project project
          WHERE project.id = member.project_id
            AND project.delete_flag = FALSE
      )
      OR NOT EXISTS (
          SELECT 1 FROM agent_user app_user
          WHERE app_user.id = member.user_id
            AND app_user.delete_flag = 0
      )
  );

-- 5.3 Documents.
UPDATE agent_document document
SET owner_scope = CASE
        WHEN document.owner_scope = 'TENANT' THEN
            COALESCE((
                SELECT CASE tenant.tenant_kind
                           WHEN 'PLATFORM' THEN 'PLATFORM'
                           WHEN 'ENTERPRISE' THEN 'ENTERPRISE'
                           WHEN 'ORGANIZATION' THEN 'ORGANIZATION'
                           ELSE 'USER'
                       END
                FROM sys_tenant tenant
                WHERE tenant.id = document.tenant_id
            ), 'USER')
        ELSE 'USER'
    END,
    updated_at = NOW(),
    updated_by = 'system'
WHERE document.owner_scope IS NULL
   OR document.owner_scope NOT IN ('PLATFORM', 'ENTERPRISE', 'ORGANIZATION', 'USER');

UPDATE agent_document document
SET folder_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE document.folder_id = 0
   OR (document.folder_id IS NOT NULL
       AND NOT EXISTS (
           SELECT 1 FROM agent_document_folder folder
           WHERE folder.id = document.folder_id
             AND folder.delete_flag = FALSE
       ));

UPDATE agent_document document
SET session_id = 0,
    updated_at = NOW(),
    updated_by = 'system'
WHERE document.session_id <> 0
  AND NOT EXISTS (
      SELECT 1 FROM agent_session session
      WHERE session.id = document.session_id
        AND session.delete_flag = 0
  );

UPDATE agent_document document
SET instance_id = 0,
    updated_at = NOW(),
    updated_by = 'system'
WHERE document.instance_id <> 0
  AND NOT EXISTS (
      SELECT 1 FROM agent_instance instance
      WHERE instance.id = document.instance_id
        AND instance.delete_flag = 0
  );

UPDATE agent_document_folder folder
SET parent_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE folder.parent_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_document_folder parent_folder
      WHERE parent_folder.id = folder.parent_id
        AND parent_folder.delete_flag = FALSE
  );

UPDATE agent_document_folder folder
SET instance_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE folder.instance_id IS NOT NULL
  AND (folder.instance_id = 0
       OR NOT EXISTS (
           SELECT 1 FROM agent_instance instance
           WHERE instance.id = folder.instance_id
             AND instance.delete_flag = 0
       ));

-- ------------------------------------------------------------
-- 6. MCP / Skill Hub scope convergence and duplicate merge
-- ------------------------------------------------------------
-- Legacy unique source indexes can block tenant relocation before merge;
-- V235 recreates the final unique source indexes after deduplication.
DROP INDEX IF EXISTS uk_mcp_hub_source;
DROP INDEX IF EXISTS uk_skill_hub_source;

UPDATE capability_mcp_hub hub
SET scope_kind = CASE
        WHEN upper(btrim(COALESCE(hub.scope_kind, 'TENANT'))) = 'PLATFORM' THEN 'PLATFORM'
        WHEN upper(btrim(COALESCE(hub.scope_kind, 'TENANT'))) = 'ENTERPRISE'
             AND COALESCE((
                 SELECT tenant.tenant_kind FROM sys_tenant tenant WHERE tenant.id = hub.tenant_id
             ), '') <> 'PLATFORM' THEN 'ENTERPRISE'
        ELSE CASE
                 WHEN COALESCE((
                     SELECT tenant.tenant_kind FROM sys_tenant tenant WHERE tenant.id = hub.tenant_id
                 ), '') = 'PLATFORM' THEN 'PLATFORM'
                 ELSE 'ENTERPRISE'
             END
    END,
    updated_at = NOW(),
    updated_by = 'system';

UPDATE capability_mcp_hub hub
SET tenant_id = CASE
        WHEN hub.scope_kind = 'PLATFORM' THEN COALESCE((
            SELECT tenant.id FROM sys_tenant tenant
            WHERE tenant.tenant_kind = 'PLATFORM'
            ORDER BY tenant.id ASC LIMIT 1
        ), hub.tenant_id)
        ELSE COALESCE((
            SELECT CASE
                       WHEN tenant.tenant_kind = 'ORGANIZATION'
                           THEN COALESCE(tenant.root_enterprise_id, tenant.id)
                       ELSE tenant.id
                   END
            FROM sys_tenant tenant
            WHERE tenant.id = hub.tenant_id
        ), hub.tenant_id)
    END,
    updated_at = NOW(),
    updated_by = 'system';

UPDATE capability_skill_hub hub
SET scope_kind = CASE
        WHEN upper(btrim(COALESCE(hub.scope_kind, 'TENANT'))) = 'PLATFORM' THEN 'PLATFORM'
        WHEN upper(btrim(COALESCE(hub.scope_kind, 'TENANT'))) = 'ENTERPRISE'
             AND COALESCE((
                 SELECT tenant.tenant_kind FROM sys_tenant tenant WHERE tenant.id = hub.tenant_id
             ), '') <> 'PLATFORM' THEN 'ENTERPRISE'
        ELSE CASE
                 WHEN COALESCE((
                     SELECT tenant.tenant_kind FROM sys_tenant tenant WHERE tenant.id = hub.tenant_id
                 ), '') = 'PLATFORM' THEN 'PLATFORM'
                 ELSE 'ENTERPRISE'
             END
    END,
    updated_at = NOW(),
    updated_by = 'system';

UPDATE capability_skill_hub hub
SET tenant_id = CASE
        WHEN hub.scope_kind = 'PLATFORM' THEN COALESCE((
            SELECT tenant.id FROM sys_tenant tenant
            WHERE tenant.tenant_kind = 'PLATFORM'
            ORDER BY tenant.id ASC LIMIT 1
        ), hub.tenant_id)
        ELSE COALESCE((
            SELECT CASE
                       WHEN tenant.tenant_kind = 'ORGANIZATION'
                           THEN COALESCE(tenant.root_enterprise_id, tenant.id)
                       ELSE tenant.id
                   END
            FROM sys_tenant tenant
            WHERE tenant.id = hub.tenant_id
        ), hub.tenant_id)
    END,
    updated_at = NOW(),
    updated_by = 'system';

-- MCP hub conflict merge: same source first, then same non-empty name.
CREATE TEMP TABLE tmp_v234_mcp_hub_map AS
SELECT duplicate_hub.id AS old_hub_id,
       canonical_hub.id AS canonical_hub_id
FROM (
    SELECT hub.id,
           FIRST_VALUE(hub.id) OVER (
               PARTITION BY hub.tenant_id, hub.source_mcp_id
               ORDER BY hub.version DESC NULLS LAST,
                        hub.updated_at DESC NULLS LAST,
                        hub.id DESC
           ) AS canonical_hub_id
    FROM capability_mcp_hub hub
    WHERE hub.delete_flag = 0
      AND hub.source_mcp_id IS NOT NULL
) duplicate_hub
JOIN capability_mcp_hub canonical_hub
  ON canonical_hub.id = duplicate_hub.canonical_hub_id
WHERE duplicate_hub.id <> duplicate_hub.canonical_hub_id;

CREATE TEMP TABLE tmp_v234_mcp_hub_name_map AS
SELECT duplicate_hub.hub_id AS old_hub_id,
       duplicate_hub.canonical_hub_id
FROM (
    SELECT hub.id AS hub_id,
           FIRST_VALUE(hub.id) OVER (
               PARTITION BY hub.tenant_id, btrim(hub.name)
               ORDER BY hub.version DESC NULLS LAST,
                        hub.updated_at DESC NULLS LAST,
                        hub.id DESC
           ) AS canonical_hub_id
    FROM capability_mcp_hub hub
    WHERE hub.delete_flag = 0
      AND btrim(COALESCE(hub.name, '')) <> ''
      AND hub.id NOT IN (SELECT old_hub_id FROM tmp_v234_mcp_hub_map)
) duplicate_hub
WHERE duplicate_hub.hub_id <> duplicate_hub.canonical_hub_id;

UPDATE tmp_v234_mcp_hub_map hub_map
SET canonical_hub_id = name_map.canonical_hub_id
FROM tmp_v234_mcp_hub_name_map name_map
WHERE hub_map.canonical_hub_id = name_map.old_hub_id;

INSERT INTO tmp_v234_mcp_hub_map (old_hub_id, canonical_hub_id)
SELECT old_hub_id, canonical_hub_id
FROM tmp_v234_mcp_hub_name_map;

-- Skill hub conflict merge.
CREATE TEMP TABLE tmp_v234_skill_hub_map AS
SELECT duplicate_hub.id AS old_hub_id,
       canonical_hub.id AS canonical_hub_id
FROM (
    SELECT hub.id,
           FIRST_VALUE(hub.id) OVER (
               PARTITION BY hub.tenant_id, hub.source_skill_id
               ORDER BY hub.version DESC NULLS LAST,
                        hub.updated_at DESC NULLS LAST,
                        hub.id DESC
           ) AS canonical_hub_id
    FROM capability_skill_hub hub
    WHERE hub.delete_flag = 0
      AND hub.source_skill_id IS NOT NULL
) duplicate_hub
JOIN capability_skill_hub canonical_hub
  ON canonical_hub.id = duplicate_hub.canonical_hub_id
WHERE duplicate_hub.id <> duplicate_hub.canonical_hub_id;

CREATE TEMP TABLE tmp_v234_skill_hub_name_map AS
SELECT duplicate_hub.hub_id AS old_hub_id,
       duplicate_hub.canonical_hub_id
FROM (
    SELECT hub.id AS hub_id,
           FIRST_VALUE(hub.id) OVER (
               PARTITION BY hub.tenant_id, btrim(hub.name)
               ORDER BY hub.version DESC NULLS LAST,
                        hub.updated_at DESC NULLS LAST,
                        hub.id DESC
           ) AS canonical_hub_id
    FROM capability_skill_hub hub
    WHERE hub.delete_flag = 0
      AND btrim(COALESCE(hub.name, '')) <> ''
      AND hub.id NOT IN (SELECT old_hub_id FROM tmp_v234_skill_hub_map)
) duplicate_hub
WHERE duplicate_hub.hub_id <> duplicate_hub.canonical_hub_id;

UPDATE tmp_v234_skill_hub_map hub_map
SET canonical_hub_id = name_map.canonical_hub_id
FROM tmp_v234_skill_hub_name_map name_map
WHERE hub_map.canonical_hub_id = name_map.old_hub_id;

INSERT INTO tmp_v234_skill_hub_map (old_hub_id, canonical_hub_id)
SELECT old_hub_id, canonical_hub_id
FROM tmp_v234_skill_hub_name_map;

CREATE TEMP TABLE tmp_v234_mcp_hub_merge_counts AS
SELECT hub_map.canonical_hub_id,
       SUM(COALESCE(hub.install_count, 0))::INT AS extra_install_count
FROM tmp_v234_mcp_hub_map hub_map
JOIN capability_mcp_hub hub ON hub.id = hub_map.old_hub_id
GROUP BY hub_map.canonical_hub_id;

CREATE TEMP TABLE tmp_v234_skill_hub_merge_counts AS
SELECT hub_map.canonical_hub_id,
       SUM(COALESCE(hub.install_count, 0))::INT AS extra_install_count
FROM tmp_v234_skill_hub_map hub_map
JOIN capability_skill_hub hub ON hub.id = hub_map.old_hub_id
GROUP BY hub_map.canonical_hub_id;

-- Remap installed MCP copies and follows.
UPDATE capability_mcp copy
SET hub_mcp_id = hub_map.canonical_hub_id,
    origin_version = COALESCE(copy.origin_version, canonical_hub.version),
    synced_at = COALESCE(copy.synced_at, NOW()),
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_mcp_hub_map hub_map
JOIN capability_mcp_hub canonical_hub
  ON canonical_hub.id = hub_map.canonical_hub_id
WHERE copy.hub_mcp_id = hub_map.old_hub_id
  AND copy.hub_mcp_id <> hub_map.canonical_hub_id;

CREATE TEMP TABLE tmp_v234_mcp_follow_remap AS
SELECT follow_record.id AS follow_id,
       follow_record.user_id,
       COALESCE(hub_map.canonical_hub_id, follow_record.hub_mcp_id) AS mapped_hub_id,
       ROW_NUMBER() OVER (
           PARTITION BY follow_record.user_id,
                        COALESCE(hub_map.canonical_hub_id, follow_record.hub_mcp_id)
           ORDER BY (hub_map.old_hub_id IS NULL) DESC,
                    follow_record.id ASC
       ) AS rn
FROM capability_mcp_follow follow_record
LEFT JOIN tmp_v234_mcp_hub_map hub_map
  ON hub_map.old_hub_id = follow_record.hub_mcp_id
WHERE follow_record.delete_flag = 0;

UPDATE capability_mcp_follow follow_record
SET delete_flag = 1
FROM tmp_v234_mcp_follow_remap follow_remap
WHERE follow_record.id = follow_remap.follow_id
  AND follow_remap.rn > 1;

UPDATE capability_mcp_follow follow_record
SET hub_mcp_id = follow_remap.mapped_hub_id
FROM tmp_v234_mcp_follow_remap follow_remap
WHERE follow_record.id = follow_remap.follow_id
  AND follow_remap.rn = 1
  AND follow_record.hub_mcp_id <> follow_remap.mapped_hub_id;

UPDATE capability_mcp_hub hub
SET install_count = COALESCE(hub.install_count, 0) + COALESCE(counts.extra_install_count, 0),
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_mcp_hub_merge_counts counts
WHERE hub.id = counts.canonical_hub_id;

UPDATE capability_mcp_hub hub
SET follow_count = active_follow.cnt,
    updated_at = NOW(),
    updated_by = 'system'
FROM (
    SELECT hub_row.id,
           (SELECT COUNT(*)
            FROM capability_mcp_follow follow_record
            WHERE follow_record.hub_mcp_id = hub_row.id
              AND follow_record.delete_flag = 0)::INT AS cnt
    FROM capability_mcp_hub hub_row
    WHERE hub_row.delete_flag = 0
) active_follow
WHERE hub.id = active_follow.id
  AND hub.follow_count IS DISTINCT FROM active_follow.cnt;

UPDATE capability_mcp_hub hub
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM (SELECT DISTINCT old_hub_id FROM tmp_v234_mcp_hub_map) loser
WHERE hub.id = loser.old_hub_id
  AND hub.delete_flag = 0;

-- Remap installed Skill copies and follows.
UPDATE capability_skill copy
SET hub_skill_id = hub_map.canonical_hub_id,
    origin_skill_id = COALESCE(canonical_hub.source_skill_id, copy.origin_skill_id),
    origin_version = COALESCE(copy.origin_version, canonical_hub.version),
    synced_at = COALESCE(copy.synced_at, NOW()),
    synced_from_version = COALESCE(copy.synced_from_version, copy.origin_version, canonical_hub.version),
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_skill_hub_map hub_map
JOIN capability_skill_hub canonical_hub
  ON canonical_hub.id = hub_map.canonical_hub_id
WHERE copy.hub_skill_id = hub_map.old_hub_id
  AND copy.hub_skill_id <> hub_map.canonical_hub_id;

CREATE TEMP TABLE tmp_v234_skill_follow_remap AS
SELECT follow_record.id AS follow_id,
       follow_record.user_id,
       COALESCE(hub_map.canonical_hub_id, follow_record.hub_skill_id) AS mapped_hub_id,
       ROW_NUMBER() OVER (
           PARTITION BY follow_record.user_id,
                        COALESCE(hub_map.canonical_hub_id, follow_record.hub_skill_id)
           ORDER BY (hub_map.old_hub_id IS NULL) DESC,
                    follow_record.id ASC
       ) AS rn
FROM capability_skill_follow follow_record
LEFT JOIN tmp_v234_skill_hub_map hub_map
  ON hub_map.old_hub_id = follow_record.hub_skill_id
WHERE follow_record.delete_flag = 0;

UPDATE capability_skill_follow follow_record
SET delete_flag = 1
FROM tmp_v234_skill_follow_remap follow_remap
WHERE follow_record.id = follow_remap.follow_id
  AND follow_remap.rn > 1;

UPDATE capability_skill_follow follow_record
SET hub_skill_id = follow_remap.mapped_hub_id
FROM tmp_v234_skill_follow_remap follow_remap
WHERE follow_record.id = follow_remap.follow_id
  AND follow_remap.rn = 1
  AND follow_record.hub_skill_id <> follow_remap.mapped_hub_id;

UPDATE capability_skill_hub hub
SET install_count = COALESCE(hub.install_count, 0) + COALESCE(counts.extra_install_count, 0),
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_skill_hub_merge_counts counts
WHERE hub.id = counts.canonical_hub_id;

UPDATE capability_skill_hub hub
SET follow_count = active_follow.cnt,
    updated_at = NOW(),
    updated_by = 'system'
FROM (
    SELECT hub_row.id,
           (SELECT COUNT(*)
            FROM capability_skill_follow follow_record
            WHERE follow_record.hub_skill_id = hub_row.id
              AND follow_record.delete_flag = 0)::INT AS cnt
    FROM capability_skill_hub hub_row
    WHERE hub_row.delete_flag = 0
) active_follow
WHERE hub.id = active_follow.id
  AND hub.follow_count IS DISTINCT FROM active_follow.cnt;

UPDATE capability_skill_hub hub
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
FROM (SELECT DISTINCT old_hub_id FROM tmp_v234_skill_hub_map) loser
WHERE hub.id = loser.old_hub_id
  AND hub.delete_flag = 0;

-- Clear dangling source/origin references on active snapshots/copies.
UPDATE capability_mcp_hub hub
SET source_mcp_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE hub.delete_flag = 0
  AND hub.source_mcp_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM capability_mcp source
      WHERE source.id = hub.source_mcp_id
        AND source.delete_flag = 0
  );

UPDATE capability_skill_hub hub
SET source_skill_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE hub.delete_flag = 0
  AND hub.source_skill_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM capability_skill source
      WHERE source.id = hub.source_skill_id
        AND source.delete_flag = 0
  );

UPDATE capability_skill skill
SET origin_skill_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE skill.delete_flag = 0
  AND skill.origin_skill_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM capability_skill source
      WHERE source.id = skill.origin_skill_id
        AND source.delete_flag = 0
  );

-- CLI local rows already have version = 1 from V232 defaults; normalize any
-- historical null sync flags defensively.
UPDATE capability_cli cli
SET version = 1,
    auto_update = FALSE,
    updated_at = NOW(),
    updated_by = 'system'
WHERE cli.version IS NULL
   OR cli.version < 1
   OR cli.auto_update IS NULL;

-- ------------------------------------------------------------
-- 7. Built-in role permission matrix rebuild
-- ------------------------------------------------------------
INSERT INTO sys_role (name, code, tenant_id, description, status)
SELECT 'Enterprise Admin', 'ENTERPRISE_ADMIN', NULL,
       'Enterprise administrator template', 'ACTIVE'
WHERE NOT EXISTS (
    SELECT 1 FROM sys_role
    WHERE tenant_id IS NULL AND code = 'ENTERPRISE_ADMIN'
);

INSERT INTO sys_role (name, code, tenant_id, description, status)
SELECT 'Organization Admin', 'ORG_ADMIN', NULL,
       'Organization administrator template', 'ACTIVE'
WHERE NOT EXISTS (
    SELECT 1 FROM sys_role
    WHERE tenant_id IS NULL AND code = 'ORG_ADMIN'
);

INSERT INTO sys_role (name, code, tenant_id, description, status)
SELECT 'User', 'USER', NULL,
       'Ordinary user template', 'ACTIVE'
WHERE NOT EXISTS (
    SELECT 1 FROM sys_role
    WHERE tenant_id IS NULL AND code = 'USER'
);

CREATE TEMP TABLE tmp_v234_role_matrix AS
SELECT role.id AS role_id,
       CASE
           WHEN role.code = 'USER' THEN 'USER'
           WHEN role.tenant_id IS NULL AND role.code = 'ENTERPRISE_ADMIN' THEN 'ENTERPRISE_ADMIN'
           WHEN role.tenant_id IS NULL AND role.code = 'ORG_ADMIN' THEN 'ORG_ADMIN'
           WHEN role.tenant_id IS NULL AND role.code = 'TENANT_ADMIN' THEN 'PLATFORM_ADMIN'
           WHEN role.tenant_id IS NOT NULL
                AND tenant.tenant_kind = 'PLATFORM'
                AND role.code IN ('TENANT_ADMIN', 'ENTERPRISE_ADMIN', 'ORG_ADMIN')
               THEN 'PLATFORM_ADMIN'
           WHEN role.code = 'ENTERPRISE_ADMIN' THEN 'ENTERPRISE_ADMIN'
           WHEN role.code = 'ORG_ADMIN' THEN 'ORG_ADMIN'
           WHEN role.code = 'TENANT_ADMIN' AND tenant.tenant_kind = 'ORGANIZATION' THEN 'ORG_ADMIN'
           WHEN role.code = 'TENANT_ADMIN' THEN 'ENTERPRISE_ADMIN'
       END AS matrix_code
FROM sys_role role
LEFT JOIN sys_tenant tenant ON tenant.id = role.tenant_id
WHERE role.code IN ('USER', 'ENTERPRISE_ADMIN', 'ORG_ADMIN', 'TENANT_ADMIN');

DELETE FROM tmp_v234_role_matrix WHERE matrix_code IS NULL;

DELETE FROM sys_role_permission role_permission
USING tmp_v234_role_matrix role_matrix
WHERE role_permission.role_id = role_matrix.role_id;

INSERT INTO sys_role_permission (role_id, permission_id, status)
SELECT role_matrix.role_id,
       permission.id,
       'ACTIVE'
FROM tmp_v234_role_matrix role_matrix
CROSS JOIN sys_permission permission
WHERE
    (role_matrix.matrix_code = 'USER' AND NOT (
        permission.code = 'admin'
        OR permission.code LIKE 'admin:%'
        OR permission.code IN (
            'model:provider:tenant',
            'instance:tenant',
            'application:tenant:manage',
            'org:create-child'
        )
    ))
    OR (role_matrix.matrix_code = 'ORG_ADMIN' AND NOT (
        permission.code = 'org:create-child'
        OR permission.code = 'admin:enterprise'
        OR permission.code LIKE 'admin:enterprise:%'
        OR permission.code IN (
            'admin:organization:create',
            'admin:organization:delete',
            'admin:tenant:create',
            'admin:tenant:delete',
            'model:provider:tenant',
            'instance:tenant',
            'admin:completions:create',
            'admin:completions:update',
            'admin:completions:delete'
        )
        OR permission.code = 'admin:settings'
        OR permission.code LIKE 'admin:settings:%'
        OR permission.code = 'admin:dictionary'
        OR permission.code LIKE 'admin:dictionary:%'
        OR permission.code = 'admin:permission'
        OR permission.code LIKE 'admin:permission:%'
        OR permission.code = 'admin:identity-provider'
        OR permission.code LIKE 'admin:identity-provider:%'
        OR permission.code = 'admin:audit-log'
        OR permission.code LIKE 'admin:audit-log:%'
    ))
    OR (role_matrix.matrix_code = 'ENTERPRISE_ADMIN' AND NOT (
        permission.code IN (
            'admin:enterprise',
            'admin:enterprise:read',
            'admin:enterprise:create',
            'admin:enterprise:update',
            'admin:enterprise:delete',
            'admin:enterprise:assign'
        )
        OR permission.code = 'admin:settings'
        OR permission.code LIKE 'admin:settings:%'
        OR permission.code = 'admin:dictionary'
        OR permission.code LIKE 'admin:dictionary:%'
        OR permission.code = 'admin:permission'
        OR permission.code LIKE 'admin:permission:%'
        OR permission.code = 'admin:identity-provider'
        OR permission.code LIKE 'admin:identity-provider:%'
        OR permission.code = 'admin:audit-log'
        OR permission.code LIKE 'admin:audit-log:%'
    ))
    OR (role_matrix.matrix_code = 'PLATFORM_ADMIN' AND NOT (
        permission.code = 'admin:completions'
        OR permission.code LIKE 'admin:completions:%'
    ));

INSERT INTO sys_audit_log (
    user_id, username, action, resource_type, resource_id, detail,
    success, created_at, delete_flag, tenant_id
)
SELECT NULL,
       'system',
       'MIGRATION_PERMISSION_MATRIX_REBUILD',
       'Role',
       'builtin-role-matrix',
       'V234 rebuilt built-in role permission matrix for USER, ORG_ADMIN, ENTERPRISE_ADMIN and platform tenant admin roles',
       TRUE,
       NOW(),
       0,
       NULL
WHERE NOT EXISTS (
    SELECT 1 FROM sys_audit_log audit
    WHERE audit.action = 'MIGRATION_PERMISSION_MATRIX_REBUILD'
      AND audit.resource_type = 'Role'
      AND audit.resource_id = 'builtin-role-matrix'
);

-- ------------------------------------------------------------
-- 8. Defensive dangling-reference cleanup
-- ------------------------------------------------------------
UPDATE agent_run run_record
SET model_route_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE run_record.delete_flag = 0
  AND run_record.model_route_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_model_route route
      WHERE route.id = run_record.model_route_id
        AND route.delete_flag = 0
  );

UPDATE agent_session session
SET summary_model_route_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE session.delete_flag = 0
  AND session.summary_model_route_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_model_route route
      WHERE route.id = session.summary_model_route_id
        AND route.delete_flag = 0
  );

UPDATE agent_input_message input_message
SET model_route_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE input_message.delete_flag = FALSE
  AND input_message.model_route_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_model_route route
      WHERE route.id = input_message.model_route_id
        AND route.delete_flag = 0
  );

UPDATE agent_session session
SET agent_instance_id = enterprise_instance.group_instance_id,
    updated_at = NOW(),
    updated_by = 'system'
FROM tmp_v234_tenant_scope scope
JOIN tmp_v234_enterprise_instance enterprise_instance
  ON enterprise_instance.enterprise_id = scope.enterprise_root_id
WHERE session.tenant_id = scope.tenant_id
  AND session.delete_flag = 0
  AND session.agent_instance_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM agent_instance instance
      WHERE instance.id = session.agent_instance_id
        AND instance.delete_flag = 0
  )
  AND enterprise_instance.group_instance_id IS NOT NULL;

UPDATE agent_task task
SET instance_id = NULL,
    session_id = NULL,
    run_id = NULL,
    updated_at = NOW(),
    updated_by = 'system'
WHERE task.delete_flag = 0
  AND (
      (task.instance_id IS NOT NULL
       AND NOT EXISTS (
           SELECT 1 FROM agent_instance instance
           WHERE instance.id = task.instance_id
             AND instance.delete_flag = 0
       ))
      OR (task.session_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM agent_session session
              WHERE session.id = task.session_id
                AND session.delete_flag = 0
          ))
      OR (task.run_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM agent_run run_record
              WHERE run_record.id = task.run_id
                AND run_record.delete_flag = 0
          ))
  );

UPDATE agent_task_automation automation
SET delete_flag = 1,
    updated_at = NOW(),
    updated_by = 'system'
WHERE automation.delete_flag = 0
  AND (
      NOT EXISTS (
          SELECT 1 FROM agent_instance instance
          WHERE instance.id = automation.instance_id
            AND instance.delete_flag = 0
      )
      OR NOT EXISTS (
          SELECT 1 FROM agent_session session
          WHERE session.id = automation.session_id
            AND session.delete_flag = 0
      )
  );

UPDATE agent_super_agent super_agent
SET router_instance_id = CASE
        WHEN super_agent.router_instance_id IS NOT NULL
         AND NOT EXISTS (
             SELECT 1 FROM agent_instance instance
             WHERE instance.id = super_agent.router_instance_id
               AND instance.delete_flag = 0
         ) THEN NULL
        ELSE super_agent.router_instance_id
    END,
    worker_instance_id = CASE
        WHEN super_agent.worker_instance_id IS NOT NULL
         AND NOT EXISTS (
             SELECT 1 FROM agent_instance instance
             WHERE instance.id = super_agent.worker_instance_id
               AND instance.delete_flag = 0
         ) THEN NULL
        ELSE super_agent.worker_instance_id
    END,
    updated_at = NOW(),
    updated_by = 'system'
WHERE super_agent.delete_flag = FALSE
  AND (
      (super_agent.router_instance_id IS NOT NULL
       AND NOT EXISTS (
           SELECT 1 FROM agent_instance instance
           WHERE instance.id = super_agent.router_instance_id
             AND instance.delete_flag = 0
       ))
      OR (super_agent.worker_instance_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM agent_instance instance
              WHERE instance.id = super_agent.worker_instance_id
                AND instance.delete_flag = 0
          ))
  );

-- Remap or drop route fallback references that point to archived routes.
UPDATE agent_model_route route
SET fallback_ids = cleaned.new_fallback_ids,
    updated_at = NOW(),
    updated_by = 'system'
FROM (
    SELECT source.id,
           COALESCE(
               jsonb_agg(target.id::text ORDER BY element.ordinality)
                   FILTER (WHERE target.id IS NOT NULL),
               '[]'::jsonb
           ) AS new_fallback_ids
    FROM agent_model_route source
    LEFT JOIN LATERAL jsonb_array_elements_text(source.fallback_ids)
        WITH ORDINALITY AS element(value, ordinality) ON TRUE
    LEFT JOIN tmp_v234_route_map route_map
      ON element.value ~ '^[0-9]+$'
     AND route_map.old_route_id = element.value::bigint
    LEFT JOIN agent_model_route target
      ON target.id = COALESCE(
             route_map.canonical_route_id,
             CASE
                 WHEN element.value ~ '^[0-9]+$' THEN element.value::bigint
             END
         )
     AND target.delete_flag = 0
    WHERE source.delete_flag = 0
      AND source.fallback_ids IS NOT NULL
      AND jsonb_typeof(source.fallback_ids) = 'array'
    GROUP BY source.id
) cleaned
WHERE route.id = cleaned.id
  AND route.fallback_ids IS DISTINCT FROM cleaned.new_fallback_ids;

-- ------------------------------------------------------------
-- 9. Drop migration helper temporary tables
-- ------------------------------------------------------------
DROP TABLE IF EXISTS tmp_v234_completion_types;
DROP TABLE IF EXISTS tmp_v234_template_source_items;
DROP TABLE IF EXISTS tmp_v234_template_provider;
DROP TABLE IF EXISTS tmp_v234_template_route;
DROP TABLE IF EXISTS tmp_v234_template_instances;
DROP TABLE IF EXISTS tmp_v234_template_completions;
DROP TABLE IF EXISTS tmp_v234_tenant_template;
DROP TABLE IF EXISTS tmp_v234_tenant_template_id;
DROP TABLE IF EXISTS tmp_v234_tenant_scope;
DROP TABLE IF EXISTS tmp_v234_enterprise_tenants;
DROP TABLE IF EXISTS tmp_v234_provider_rank;
DROP TABLE IF EXISTS tmp_v234_provider_map;
DROP TABLE IF EXISTS tmp_v234_route_map;
DROP TABLE IF EXISTS tmp_v234_enterprise_provider;
DROP TABLE IF EXISTS tmp_v234_enterprise_route;
DROP TABLE IF EXISTS tmp_v234_instance_router_rank;
DROP TABLE IF EXISTS tmp_v234_personal_routers;
DROP TABLE IF EXISTS tmp_v234_instance_map;
DROP TABLE IF EXISTS tmp_v234_enterprise_instance;
DROP TABLE IF EXISTS tmp_v234_completion_candidates;
DROP TABLE IF EXISTS tmp_v234_completion_canonical;
DROP TABLE IF EXISTS tmp_v234_completion_map;
DROP TABLE IF EXISTS tmp_v234_user_default_route;
DROP TABLE IF EXISTS tmp_v234_cleanup_user_routes;
DROP TABLE IF EXISTS tmp_v234_app_key_renames;
DROP TABLE IF EXISTS tmp_v234_mcp_hub_map;
DROP TABLE IF EXISTS tmp_v234_mcp_hub_name_map;
DROP TABLE IF EXISTS tmp_v234_mcp_follow_remap;
DROP TABLE IF EXISTS tmp_v234_mcp_hub_merge_counts;
DROP TABLE IF EXISTS tmp_v234_skill_hub_map;
DROP TABLE IF EXISTS tmp_v234_skill_hub_name_map;
DROP TABLE IF EXISTS tmp_v234_skill_follow_remap;
DROP TABLE IF EXISTS tmp_v234_skill_hub_merge_counts;
DROP TABLE IF EXISTS tmp_v234_role_matrix;
