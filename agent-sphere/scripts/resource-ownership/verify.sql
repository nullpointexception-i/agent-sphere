-- ============================================================
-- Resource ownership upgrade: post-migration verification (read-only)
--
-- Run after V232 / V233 for schema checks; run again after V234 / V235
-- for full data and cleanup verification. Every statement is a
-- read-only SELECT.
--
-- expected_after indicates the migration stage at which a failing check
-- must become PASS:
--   V232/V233  schema and permission catalogue installed
--   V234       canonical data migration and legacy value cleanup
--   V235       legacy column/config cleanup and final constraints
--
-- Usage:
--   psql -v ON_ERROR_STOP=1 -f scripts/resource-ownership/verify.sql
-- ============================================================

-- ------------------------------------------------------------
-- Result set 1: schema, catalogue, and data invariant checks
-- ------------------------------------------------------------
WITH scope_values AS (
    SELECT 'PLATFORM'::text AS platform_scope,
           'ENTERPRISE'::text AS enterprise_scope,
           'ORGANIZATION'::text AS organization_scope,
           'USER'::text AS user_scope,
           'TENANT'::text AS legacy_tenant_scope
),
constants AS (
    SELECT sv.*,
           ARRAY[sv.platform_scope, sv.enterprise_scope, sv.organization_scope, sv.user_scope]::text[] AS all_owner_scopes,
           ARRAY[sv.user_scope, sv.enterprise_scope]::text[] AS model_owner_scopes,
           ARRAY[sv.platform_scope, sv.enterprise_scope, sv.organization_scope]::text[] AS shared_app_scopes,
           ARRAY[sv.enterprise_scope, sv.organization_scope]::text[] AS project_tenant_scopes,
           ARRAY[sv.platform_scope, sv.enterprise_scope]::text[] AS hub_scopes,
           ARRAY['mcp', 'skill', 'cli']::text[] AS capability_types,
           ARRAY['GROUP_ROUTER', 'PROJECT_ROUTER']::text[] AS router_roles,
           ARRAY['capability:cli:publish', 'capability:cli:install']::text[] AS cli_permission_codes,
           ARRAY['USER', 'ORG_ADMIN', 'ENTERPRISE_ADMIN']::text[] AS builtin_role_codes,
           ARRAY['USER', 'DEMO']::text[] AS ordinary_role_codes,
           'capability'::text AS capability_menu_code,
           'admin:%'::text AS admin_permission_pattern,
           'user.resource-template'::text AS user_template_config_key,
           'tenant.resource-template'::text AS tenant_template_config_key,
           'PRIVATE'::text AS private_visibility,
           ARRAY[
               'id', 'tenant_id', 'scope_kind', 'source_cli_id', 'publisher_user_id',
               'name', 'description', 'command_template', 'param_schema', 'working_dir',
               'compress_enabled', 'access_mode', 'security_level', 'approval_scope',
               'version', 'source_version', 'install_count', 'follow_count', 'status',
               'delete_flag', 'created_by', 'updated_by', 'created_at', 'updated_at'
           ]::text[] AS cli_hub_columns,
           ARRAY[
               'id', 'tenant_id', 'user_id', 'hub_cli_id', 'delete_flag', 'created_at'
           ]::text[] AS cli_follow_columns,
           ARRAY[
               'version', 'hub_cli_id', 'auto_update', 'origin_version',
               'synced_at', 'synced_from_version'
           ]::text[] AS cli_local_columns,
           ARRAY[
               'uk_cli_hub_source', 'idx_cli_hub_tenant_scope', 'idx_cli_hub_source_cli',
               'uk_cli_follow', 'idx_cli_follow_hub', 'idx_cli_owner',
               'idx_cli_hub_ref', 'idx_cli_auto_update'
           ]::text[] AS cli_index_names,
           ARRAY[
               'idx_completions_scope_business', 'idx_completions_call_completions',
               'idx_completions_call_caller_tenant'
           ]::text[] AS completions_index_names,
           ARRAY[
               'uk_completions_tenant_business_type',
               'uk_provider_enterprise_name', 'uk_provider_user_name',
               'idx_provider_tenant_scope_creator',
               'uk_route_enterprise_default', 'uk_route_user_default',
               'idx_route_tenant_scope_creator',
               'uk_instance_enterprise_group_router', 'uk_instance_enterprise_project_router',
               'idx_instance_tenant_creator_role_status', 'idx_instance_tenant_scope_role_status',
               'uk_biz_application_app_key', 'idx_biz_application_tenant_scope_status',
               'uk_mcp_hub_source', 'uk_skill_hub_source',
               'idx_mcp_hub_tenant_scope', 'idx_skill_hub_tenant_scope',
               'idx_mcp_owner', 'idx_skill_owner', 'idx_cli_owner'
           ]::text[] AS final_index_names,
           ARRAY[
               'uk_route_default_owner', 'uk_biz_application_key',
               'uk_instance_group_router_tenant', 'uk_instance_project_router_tenant'
           ]::text[] AS removed_index_names,
           ARRAY[
               'resume_parse', 'five_dim_match', 'outreach', 'nl_search',
               'org_collect', 'recommend_reason', 'interview_questions', 'profile_generate'
           ]::text[] AS required_completion_business_types,
           ARRAY[
               'model_provider', 'model_route', 'instance', 'completions'
           ]::text[] AS allowed_template_types,
           ARRAY[
               'admin:completions', 'admin:completions:read', 'admin:completions:create',
               'admin:completions:update', 'admin:completions:delete'
           ]::text[] AS completions_permission_codes,
           ARRAY[
               'model:provider:tenant', 'instance:tenant', 'application:tenant:manage'
           ]::text[] AS shared_manage_permission_codes
    FROM scope_values sv
),
checks AS (
    -- ----- V232 / V233 schema checks -----
    SELECT 'capability_cli_hub table exists'::text AS check_name,
           'schema'::text AS category,
           'V232/V233'::text AS expected_after,
           CASE
               WHEN to_regclass('capability_cli_hub') IS NULL THEN 1::bigint
               ELSE 0::bigint
           END AS violations
    UNION ALL
    SELECT 'capability_cli_hub columns complete',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.cli_hub_columns) AS expected(column_name)
               WHERE NOT EXISTS (
                   SELECT 1
                   FROM information_schema.columns col
                   WHERE col.table_schema = current_schema()
                     AND col.table_name = 'capability_cli_hub'
                     AND col.column_name = expected.column_name
               )
           )
    UNION ALL
    SELECT 'capability_cli_follow columns complete',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.cli_follow_columns) AS expected(column_name)
               WHERE NOT EXISTS (
                   SELECT 1
                   FROM information_schema.columns col
                   WHERE col.table_schema = current_schema()
                     AND col.table_name = 'capability_cli_follow'
                     AND col.column_name = expected.column_name
               )
           )
    UNION ALL
    SELECT 'capability_cli sync columns complete',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.cli_local_columns) AS expected(column_name)
               WHERE NOT EXISTS (
                   SELECT 1
                   FROM information_schema.columns col
                   WHERE col.table_schema = current_schema()
                     AND col.table_name = 'capability_cli'
                     AND col.column_name = expected.column_name
               )
           )
    UNION ALL
    SELECT 'capability_cli version column default is 1',
           'schema',
           'V232/V233',
           (
               SELECT CASE
                          WHEN EXISTS (
                              SELECT 1
                              FROM information_schema.columns col
                              WHERE col.table_schema = current_schema()
                                AND col.table_name = 'capability_cli'
                                AND col.column_name = 'version'
                                AND col.data_type = 'integer'
                                AND col.is_nullable = 'NO'
                                AND col.column_default LIKE '%1%'
                          ) THEN 0::bigint
                          ELSE 1::bigint
                      END
           )
    UNION ALL
    SELECT 'capability_cli_hub scope constraint allows only hub scopes',
           'schema',
           'V232/V233',
           (
               SELECT CASE
                          WHEN EXISTS (
                              SELECT 1
                              FROM pg_constraint pc
                              WHERE pc.conrelid = to_regclass('capability_cli_hub')
                                AND pc.conname = 'ck_cli_hub_scope_kind'
                                AND pc.contype = 'c'
                                AND pg_get_constraintdef(pc.oid) ILIKE '%PLATFORM%'
                                AND pg_get_constraintdef(pc.oid) ILIKE '%ENTERPRISE%'
                                AND pg_get_constraintdef(pc.oid) NOT ILIKE '%ORGANIZATION%'
                                AND pg_get_constraintdef(pc.oid) NOT ILIKE '%TENANT%'
                          ) THEN 0::bigint
                          ELSE 1::bigint
                      END
           )
    UNION ALL
    SELECT 'capability_cli_hub invalid scope_kind rows',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM capability_cli_hub hub
               CROSS JOIN constants c
               WHERE hub.scope_kind IS NULL
                  OR NOT (hub.scope_kind = ANY(c.hub_scopes))
           )
    UNION ALL
    SELECT 'CLI Hub indexes complete',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.cli_index_names) AS expected(index_name)
               WHERE to_regclass(expected.index_name) IS NULL
           )
    UNION ALL
    SELECT 'capability_cli_follow unique active index shape',
           'schema',
           'V232/V233',
           (
               SELECT CASE
                          WHEN EXISTS (
                              SELECT 1
                              FROM pg_indexes ix
                              WHERE ix.schemaname = current_schema()
                                AND ix.tablename = 'capability_cli_follow'
                                AND ix.indexname = 'uk_cli_follow'
                                AND lower(ix.indexdef) LIKE '%(tenant_id, user_id, hub_cli_id)%'
                                AND lower(ix.indexdef) LIKE '%delete_flag = 0%'
                          ) THEN 0::bigint
                          ELSE 1::bigint
                      END
           )
    UNION ALL
    SELECT 'capability_cli_follow active duplicates',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM capability_cli_follow follow_row
                   WHERE follow_row.delete_flag = 0
                   GROUP BY follow_row.tenant_id, follow_row.user_id, follow_row.hub_cli_id
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'CLI publish/install permissions installed under capability menu',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.cli_permission_codes) AS expected(code)
               WHERE NOT EXISTS (
                   SELECT 1
                   FROM sys_permission permission
                   JOIN sys_permission parent_permission
                     ON parent_permission.id = permission.parent_id
                   WHERE permission.code = expected.code
                     AND permission.type = 'BUTTON'
                     AND parent_permission.code = c.capability_menu_code
               )
           )
    UNION ALL
    SELECT 'CLI publish/install permissions granted to built-in roles',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.cli_permission_codes) AS expected_permission(code)
               CROSS JOIN unnest(c.builtin_role_codes) AS expected_role(code)
               WHERE NOT EXISTS (
                   SELECT 1
                   FROM sys_role role
                   JOIN sys_role_permission role_permission
                     ON role_permission.role_id = role.id
                    AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
                   JOIN sys_permission permission
                     ON permission.id = role_permission.permission_id
                   WHERE role.code = expected_role.code
                     AND permission.code = expected_permission.code
               )
           )
    UNION ALL
    SELECT 'agent_completions.owner_scope column definition',
           'schema',
           'V232/V233',
           (
               SELECT CASE
                          WHEN EXISTS (
                              SELECT 1
                              FROM information_schema.columns col
                              CROSS JOIN constants c
                              WHERE col.table_schema = current_schema()
                                AND col.table_name = 'agent_completions'
                                AND col.column_name = 'owner_scope'
                                AND col.data_type = 'character varying'
                                AND col.character_maximum_length = 16
                                AND col.is_nullable = 'NO'
                                AND col.column_default LIKE '%' || c.enterprise_scope || '%'
                          ) THEN 0::bigint
                          ELSE 1::bigint
                      END
           )
    UNION ALL
    SELECT 'agent_completions_call.caller_tenant_id column definition',
           'schema',
           'V232/V233',
           (
               SELECT CASE
                          WHEN EXISTS (
                              SELECT 1
                              FROM information_schema.columns col
                              WHERE col.table_schema = current_schema()
                                AND col.table_name = 'agent_completions_call'
                                AND col.column_name = 'caller_tenant_id'
                                AND col.data_type = 'bigint'
                          ) THEN 0::bigint
                          ELSE 1::bigint
                      END
           )
    UNION ALL
    SELECT 'Completions indexes complete',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.completions_index_names) AS expected(index_name)
               WHERE to_regclass(expected.index_name) IS NULL
           )
    UNION ALL
    SELECT 'agent_completions owner_scope is ENTERPRISE for all rows',
           'schema',
           'V232/V233',
           (
               SELECT COUNT(*)
               FROM agent_completions completion
               CROSS JOIN constants c
               WHERE completion.owner_scope IS NULL
                  OR completion.owner_scope <> c.enterprise_scope
           )
    -- ----- V234 data migration checks -----
    UNION ALL
    SELECT 'invalid or legacy owner_scope rows',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT owner_scope FROM agent_model_provider
                   UNION ALL
                   SELECT owner_scope FROM agent_model_route
                   UNION ALL
                   SELECT owner_scope FROM agent_api_key
                   UNION ALL
                   SELECT owner_scope FROM agent_instance
                   UNION ALL
                   SELECT owner_scope FROM biz_application
                   UNION ALL
                   SELECT owner_scope FROM pm_project
                   UNION ALL
                   SELECT owner_scope FROM agent_document
               ) scoped_rows
               CROSS JOIN constants c
               WHERE scoped_rows.owner_scope IS NULL
                  OR NOT (scoped_rows.owner_scope = ANY(c.all_owner_scopes))
           )
    UNION ALL
    SELECT 'model/instance resources outside USER or ENTERPRISE scope',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT owner_scope, delete_flag FROM agent_model_provider
                   UNION ALL
                   SELECT owner_scope, delete_flag FROM agent_model_route
                   UNION ALL
                   SELECT owner_scope, delete_flag FROM agent_api_key
                   UNION ALL
                   SELECT owner_scope, delete_flag FROM agent_instance
               ) scoped_rows
               CROSS JOIN constants c
               WHERE scoped_rows.delete_flag = 0
                 AND (scoped_rows.owner_scope IS NULL
                      OR NOT (scoped_rows.owner_scope = ANY(c.model_owner_scopes)))
           )
    UNION ALL
    SELECT 'application visibility conflicts remaining',
           'data',
           'V234',
           (
               WITH app_visibility AS (
                   SELECT CASE
                              WHEN to_jsonb(app) ? 'visibility'
                              THEN to_jsonb(app)->>'visibility'
                          END AS visibility,
                          app.owner_scope,
                          app.delete_flag
                   FROM biz_application app
               )
               SELECT COUNT(*)
               FROM app_visibility av
               CROSS JOIN constants c
               WHERE av.delete_flag = FALSE
                 AND av.visibility IS NOT NULL
                 AND NOT (
                     (av.visibility = c.private_visibility AND av.owner_scope = c.user_scope)
                     OR (av.visibility = c.legacy_tenant_scope
                         AND av.owner_scope = ANY(c.shared_app_scopes))
                 )
           )
    UNION ALL
    SELECT 'project visibility conflicts remaining',
           'data',
           'V234',
           (
               WITH project_visibility AS (
                   SELECT CASE
                              WHEN to_jsonb(project_row) ? 'visibility'
                              THEN to_jsonb(project_row)->>'visibility'
                          END AS visibility,
                          project_row.owner_scope,
                          project_row.delete_flag
                   FROM pm_project project_row
               )
               SELECT COUNT(*)
               FROM project_visibility pv
               CROSS JOIN constants c
               WHERE pv.delete_flag = FALSE
                 AND pv.visibility IS NOT NULL
                 AND NOT (
                     (pv.visibility = c.private_visibility AND pv.owner_scope = c.user_scope)
                     OR (pv.visibility = c.legacy_tenant_scope
                         AND pv.owner_scope = ANY(c.project_tenant_scopes))
                 )
           )
    UNION ALL
    SELECT 'system applications without PLATFORM scope',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM biz_application app
               CROSS JOIN constants c
               WHERE app.delete_flag = FALSE
                 AND (app.tenant_id IS NULL OR app.tenant_id = 0)
                 AND app.owner_scope IS DISTINCT FROM c.platform_scope
           )
    UNION ALL
    SELECT 'MCP/Skill Hub rows with legacy or unsupported scope_kind',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT scope_kind FROM capability_mcp_hub
                   UNION ALL
                   SELECT scope_kind FROM capability_skill_hub
               ) hub_rows
               CROSS JOIN constants c
               WHERE hub_rows.scope_kind IS NULL
                  OR NOT (hub_rows.scope_kind = ANY(c.hub_scopes))
           )
    UNION ALL
    SELECT 'MCP/Skill Hub scope does not match tenant kind',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT scope_kind, tenant_id, delete_flag FROM capability_mcp_hub
                   UNION ALL
                   SELECT scope_kind, tenant_id, delete_flag FROM capability_skill_hub
               ) hub_rows
               LEFT JOIN sys_tenant tenant ON tenant.id = hub_rows.tenant_id
               CROSS JOIN constants c
               WHERE hub_rows.delete_flag = 0
                 AND hub_rows.scope_kind IN (c.platform_scope, c.enterprise_scope)
                 AND (
                     (hub_rows.scope_kind = c.platform_scope
                         AND (tenant.tenant_kind IS NULL OR tenant.tenant_kind <> c.platform_scope))
                     OR (hub_rows.scope_kind = c.enterprise_scope
                         AND (tenant.tenant_kind IS NULL OR tenant.tenant_kind <> c.enterprise_scope))
                 )
           )
    UNION ALL
    SELECT 'duplicate active Completions per enterprise root and business_type',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM agent_completions completion
                   LEFT JOIN sys_tenant tenant ON tenant.id = completion.tenant_id
                   WHERE completion.delete_flag = 0
                     AND completion.business_type IS NOT NULL
                     AND btrim(completion.business_type) <> ''
                   GROUP BY COALESCE(tenant.root_enterprise_id, completion.tenant_id),
                            completion.business_type
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'active Completions missing enterprise route or using non-enterprise route',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM agent_completions completion
               LEFT JOIN sys_tenant tenant ON tenant.id = completion.tenant_id
               LEFT JOIN agent_model_route route ON route.id = completion.model_route_id
               CROSS JOIN constants c
               WHERE completion.delete_flag = 0
                 AND (
                     completion.model_route_id IS NULL
                     OR route.id IS NULL
                     OR route.delete_flag <> 0
                     OR route.owner_scope <> c.enterprise_scope
                     OR route.tenant_id <> COALESCE(tenant.root_enterprise_id, completion.tenant_id)
                 )
           )
    UNION ALL
    SELECT 'Completions calls missing caller_tenant_id',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM agent_completions_call call_record
               WHERE call_record.caller_tenant_id IS NULL
           )
    UNION ALL
    SELECT 'Completions calls with unknown or deleted caller_tenant_id',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM agent_completions_call call_record
               WHERE call_record.caller_tenant_id IS NOT NULL
                 AND NOT EXISTS (
                     SELECT 1
                     FROM sys_tenant tenant
                     WHERE tenant.id = call_record.caller_tenant_id
                       AND tenant.delete_flag = 0
                 )
           )
    UNION ALL
    SELECT 'duplicate active shared provider names',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM agent_model_provider provider
                   CROSS JOIN constants c
                   WHERE provider.delete_flag = 0
                     AND provider.owner_scope <> c.user_scope
                   GROUP BY provider.tenant_id, provider.owner_scope, provider.name
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'duplicate active personal provider names',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM agent_model_provider provider
                   CROSS JOIN constants c
                   WHERE provider.delete_flag = 0
                     AND provider.owner_scope = c.user_scope
                   GROUP BY provider.tenant_id, provider.created_by, provider.name
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'duplicate active shared default routes',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM agent_model_route route
                   CROSS JOIN constants c
                   WHERE route.delete_flag = 0
                     AND route.is_default = TRUE
                     AND route.owner_scope <> c.user_scope
                   GROUP BY route.tenant_id, route.owner_scope
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'duplicate active personal default routes',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM agent_model_route route
                   CROSS JOIN constants c
                   WHERE route.delete_flag = 0
                     AND route.is_default = TRUE
                     AND route.owner_scope = c.user_scope
                   GROUP BY route.tenant_id, route.created_by
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'duplicate active router instances per tenant and role',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM agent_instance instance
                   CROSS JOIN constants c
                   WHERE instance.delete_flag = 0
                     AND instance.instance_role = ANY(c.router_roles)
                   GROUP BY instance.tenant_id, instance.instance_role
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'personal instances with shared router roles',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM agent_instance instance
               CROSS JOIN constants c
               WHERE instance.delete_flag = 0
                 AND instance.owner_scope = c.user_scope
                 AND instance.instance_role = ANY(c.router_roles)
           )
    UNION ALL
    SELECT 'route/provider scope or tenant mismatch',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM agent_model_route route
               JOIN agent_model_provider provider ON provider.id = route.provider_id
               WHERE route.delete_flag = 0
                 AND provider.delete_flag = 0
                 AND (route.owner_scope <> provider.owner_scope
                      OR route.tenant_id <> provider.tenant_id)
           )
    UNION ALL
    SELECT 'API key/provider scope or tenant mismatch',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM agent_api_key api_key
               JOIN agent_model_provider provider ON provider.id = api_key.provider_id
               WHERE api_key.delete_flag = 0
                 AND provider.delete_flag = 0
                 AND (api_key.owner_scope <> provider.owner_scope
                      OR api_key.tenant_id <> provider.tenant_id)
           )
    UNION ALL
    SELECT 'instance/route scope or tenant mismatch',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM agent_instance instance
               JOIN agent_model_route route ON route.id = instance.model_route_id
               WHERE instance.delete_flag = 0
                 AND route.delete_flag = 0
                 AND (instance.owner_scope <> route.owner_scope
                      OR instance.tenant_id <> route.tenant_id)
           )
    UNION ALL
    SELECT 'application instance bindings with scope violations',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM biz_application_instance binding
               JOIN biz_application app ON app.id = binding.application_id
               JOIN agent_instance instance ON instance.id = binding.instance_id
               CROSS JOIN constants c
               WHERE binding.delete_flag = FALSE
                 AND app.delete_flag = FALSE
                 AND instance.delete_flag = 0
                 AND (
                     (app.owner_scope <> c.user_scope AND instance.owner_scope = c.user_scope)
                     OR (app.owner_scope = c.user_scope
                         AND instance.owner_scope = c.user_scope
                         AND COALESCE(
                                 app.owner_user_id,
                                 (SELECT u.id FROM agent_user u WHERE u.username = app.created_by LIMIT 1)
                             ) IS DISTINCT FROM
                             (SELECT u.id FROM agent_user u WHERE u.username = instance.created_by LIMIT 1))
                     OR (app.owner_scope <> c.user_scope
                         AND instance.owner_scope <> c.user_scope
                         AND app.owner_scope <> instance.owner_scope
                         AND NOT (app.owner_scope = c.organization_scope
                                  AND instance.owner_scope = c.enterprise_scope))
                 )
           )
    UNION ALL
    SELECT 'application instance bindings with owner_scope or tenant drift',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM biz_application_instance binding
               JOIN biz_application app ON app.id = binding.application_id
               WHERE binding.delete_flag = FALSE
                 AND app.delete_flag = FALSE
                 AND (binding.owner_scope IS DISTINCT FROM app.owner_scope
                      OR binding.tenant_id IS DISTINCT FROM app.tenant_id)
           )
    -- ----- V235 cleanup and configuration checks -----
    UNION ALL
    SELECT 'MCP/Skill Hub scope constraints still allow legacy values',
           'cleanup',
           'V235',
           (
               SELECT COUNT(*)
               FROM pg_constraint pc
               WHERE pc.conrelid IN (
                         to_regclass('capability_mcp_hub'),
                         to_regclass('capability_skill_hub')
                     )
                 AND pc.conname IN ('ck_mcp_hub_scope_kind', 'ck_skill_hub_scope_kind')
                 AND (pg_get_constraintdef(pc.oid) ILIKE '%ORGANIZATION%'
                      OR pg_get_constraintdef(pc.oid) ILIKE '%TENANT%')
           )
    UNION ALL
    SELECT 'active user.resource-template system config rows',
           'cleanup',
           'V235',
           (
               SELECT COUNT(*)
               FROM agent_system_config config
               CROSS JOIN constants c
               WHERE config.config_key = c.user_template_config_key
                 AND config.delete_flag = 0
           )
    UNION ALL
    SELECT 'active tenant.resource-template system config row count is not 1',
           'cleanup',
           'V235',
           (
               SELECT CASE
                          WHEN COUNT(*) = 1 THEN 0::bigint
                          ELSE 1::bigint
                      END
               FROM agent_system_config config
               CROSS JOIN constants c
               WHERE config.config_key = c.tenant_template_config_key
                 AND config.delete_flag = 0
           )
    UNION ALL
    SELECT 'identity provider rows still carrying non-empty resource_template',
           'cleanup',
           'V235',
           (
               SELECT COUNT(*)
               FROM agent_identity_provider provider
               WHERE COALESCE(to_jsonb(provider)->'resource_template', 'null'::jsonb)
                     NOT IN ('null'::jsonb, '{}'::jsonb, '[]'::jsonb)
           )
    UNION ALL
    SELECT 'biz_application.visibility column still exists',
           'cleanup',
           'V235',
           (
               SELECT COUNT(*)
               FROM information_schema.columns col
               WHERE col.table_schema = current_schema()
                 AND col.table_name = 'biz_application'
                 AND col.column_name = 'visibility'
           )
    UNION ALL
    SELECT 'agent_identity_provider.resource_template column still exists',
           'cleanup',
           'V235',
           (
               SELECT COUNT(*)
               FROM information_schema.columns col
               WHERE col.table_schema = current_schema()
                 AND col.table_name = 'agent_identity_provider'
                 AND col.column_name = 'resource_template'
           )
    UNION ALL
    SELECT 'ordinary roles holding admin permissions',
           'cleanup',
           'V234',
           (
               SELECT COUNT(*)
               FROM sys_role role
               JOIN sys_role_permission role_permission
                 ON role_permission.role_id = role.id
                AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
               JOIN sys_permission permission
                 ON permission.id = role_permission.permission_id
               CROSS JOIN constants c
               WHERE role.code = ANY(c.ordinary_role_codes)
                 AND permission.code LIKE c.admin_permission_pattern
           )
    UNION ALL
    SELECT 'duplicate active application app_key rows',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM biz_application application
                   WHERE application.delete_flag = FALSE
                   GROUP BY application.app_key
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'duplicate active hub source rows per tenant',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM capability_mcp_hub hub
                   WHERE hub.delete_flag = 0
                     AND hub.source_mcp_id IS NOT NULL
                   GROUP BY hub.tenant_id, hub.source_mcp_id
                   HAVING COUNT(*) > 1
                   UNION ALL
                   SELECT 1
                   FROM capability_skill_hub hub
                   WHERE hub.delete_flag = 0
                     AND hub.source_skill_id IS NOT NULL
                   GROUP BY hub.tenant_id, hub.source_skill_id
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'duplicate active hub names per tenant',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM (
                   SELECT 1
                   FROM capability_mcp_hub hub
                   WHERE hub.delete_flag = 0
                     AND btrim(COALESCE(hub.name, '')) <> ''
                   GROUP BY hub.tenant_id, btrim(hub.name)
                   HAVING COUNT(*) > 1
                   UNION ALL
                   SELECT 1
                   FROM capability_skill_hub hub
                   WHERE hub.delete_flag = 0
                     AND btrim(COALESCE(hub.name, '')) <> ''
                   GROUP BY hub.tenant_id, btrim(hub.name)
                   HAVING COUNT(*) > 1
               ) duplicates
           )
    UNION ALL
    SELECT 'tenant.resource-template matches enterprise default shape',
           'data',
           'V234',
           (
               WITH template_config AS (
                   SELECT config.config_value::jsonb AS arr
                   FROM agent_system_config config
                   CROSS JOIN constants c
                   WHERE config.config_key = c.tenant_template_config_key
                     AND config.delete_flag = 0
                     AND left(btrim(COALESCE(config.config_value, '')), 1) = '['
                   ORDER BY config.id
                   LIMIT 1
               ),
               template_items AS (
                   SELECT item.elem
                   FROM template_config
                   CROSS JOIN LATERAL jsonb_array_elements(
                       CASE
                           WHEN jsonb_typeof(template_config.arr) = 'array'
                               THEN template_config.arr
                           ELSE '[]'::jsonb
                       END
                   ) AS item(elem)
               )
               SELECT CASE
                          WHEN (SELECT COUNT(*) FROM template_config) <> 1 THEN 1::bigint
                          WHEN (SELECT COUNT(*) FROM template_config
                                WHERE jsonb_typeof(template_config.arr) <> 'array') > 0 THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                CROSS JOIN constants c
                                WHERE COALESCE(template_items.elem->>'type', '') = 'api_key'
                                   OR NOT (template_items.elem->>'type' = ANY(c.allowed_template_types))) > 0 THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                WHERE template_items.elem->>'type' = 'model_provider') <> 1 THEN 1::bigint
                          WHEN EXISTS (
                              SELECT 1
                              FROM template_items
                              WHERE template_items.elem->>'type' = 'model_provider'
                                AND (template_items.elem ? 'apiKeyId'
                                     OR template_items.elem ? 'apiKey'
                                     OR template_items.elem ? 'api_key'
                                     OR template_items.elem ? 'key')
                          ) THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                WHERE template_items.elem->>'type' = 'model_route') <> 1 THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                WHERE template_items.elem->>'type' = 'model_route'
                                  AND lower(COALESCE(template_items.elem->>'isDefault', 'false')) = 'true') <> 1 THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                WHERE template_items.elem->>'type' = 'instance') <> 2 THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                WHERE template_items.elem->>'type' = 'instance'
                                  AND template_items.elem->>'instanceRole' = 'GROUP_ROUTER') <> 1 THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                WHERE template_items.elem->>'type' = 'instance'
                                  AND template_items.elem->>'instanceRole' = 'PROJECT_ROUTER') <> 1 THEN 1::bigint
                          WHEN (SELECT COUNT(*)
                                FROM template_items
                                WHERE template_items.elem->>'type' = 'completions') <> 8 THEN 1::bigint
                          WHEN (
                              SELECT COUNT(DISTINCT template_items.elem->>'businessType')
                              FROM template_items
                              WHERE template_items.elem->>'type' = 'completions'
                          ) <> 8 THEN 1::bigint
                          WHEN EXISTS (
                              SELECT 1
                              FROM constants c
                              CROSS JOIN unnest(c.required_completion_business_types) AS expected(business_type)
                              WHERE NOT EXISTS (
                                  SELECT 1
                                  FROM template_items
                                  WHERE template_items.elem->>'type' = 'completions'
                                    AND template_items.elem->>'businessType' = expected.business_type
                                    AND NULLIF(btrim(template_items.elem->>'promptUser'), '') IS NOT NULL
                              )
                          ) THEN 1::bigint
                          ELSE 0::bigint
                      END
           )
    UNION ALL
    SELECT 'USER roles holding shared management or admin permissions',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM sys_role role
               JOIN sys_role_permission role_permission
                 ON role_permission.role_id = role.id
                AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
               JOIN sys_permission permission
                 ON permission.id = role_permission.permission_id
               CROSS JOIN constants c
               WHERE role.code = 'USER'
                 AND (permission.code = ANY(c.shared_manage_permission_codes)
                      OR permission.code = 'admin'
                      OR permission.code LIKE c.admin_permission_pattern)
           )
    UNION ALL
    SELECT 'ORG_ADMIN roles holding enterprise write permissions',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM sys_role role
               JOIN sys_role_permission role_permission
                 ON role_permission.role_id = role.id
                AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
               JOIN sys_permission permission
                 ON permission.id = role_permission.permission_id
               WHERE role.code = 'ORG_ADMIN'
                 AND permission.code IN (
                     'model:provider:tenant', 'instance:tenant',
                     'admin:completions:create', 'admin:completions:update', 'admin:completions:delete'
                 )
           )
    UNION ALL
    SELECT 'ORG_ADMIN roles missing read-only inherited permissions',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM sys_role role
               CROSS JOIN (VALUES ('admin:completions:read'), ('application:tenant:manage')) AS required(code)
               WHERE role.code = 'ORG_ADMIN'
                 AND NOT EXISTS (
                     SELECT 1
                     FROM sys_role_permission role_permission
                     JOIN sys_permission permission
                       ON permission.id = role_permission.permission_id
                     WHERE role_permission.role_id = role.id
                       AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
                       AND permission.code = required.code
                 )
           )
    UNION ALL
    SELECT 'ENTERPRISE_ADMIN roles missing enterprise shared permissions',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM sys_role role
               CROSS JOIN (
                   VALUES
                       ('model:provider:tenant'), ('instance:tenant'),
                       ('admin:completions:read'), ('admin:completions:create'),
                       ('admin:completions:update'), ('admin:completions:delete'),
                       ('application:tenant:manage')
               ) AS required(code)
               WHERE role.code = 'ENTERPRISE_ADMIN'
                 AND NOT EXISTS (
                     SELECT 1
                     FROM sys_role_permission role_permission
                     JOIN sys_permission permission
                       ON permission.id = role_permission.permission_id
                     WHERE role_permission.role_id = role.id
                       AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
                       AND permission.code = required.code
                 )
           )
    UNION ALL
    SELECT 'platform administrator roles missing platform management permissions',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM sys_role role
               JOIN sys_tenant tenant ON tenant.id = role.tenant_id
               CROSS JOIN (
                   VALUES ('instance:tenant'), ('application:tenant:manage'), ('admin:settings:update')
               ) AS required(code)
               WHERE tenant.tenant_kind = 'PLATFORM'
                 AND role.code IN ('TENANT_ADMIN', 'ENTERPRISE_ADMIN', 'ORG_ADMIN')
                 AND NOT EXISTS (
                     SELECT 1
                     FROM sys_role_permission role_permission
                     JOIN sys_permission permission
                       ON permission.id = role_permission.permission_id
                     WHERE role_permission.role_id = role.id
                       AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
                       AND permission.code = required.code
                 )
           )
    UNION ALL
    SELECT 'platform administrator roles holding completions permissions',
           'data',
           'V234',
           (
               SELECT COUNT(*)
               FROM sys_role role
               JOIN sys_tenant tenant ON tenant.id = role.tenant_id
               JOIN sys_role_permission role_permission
                 ON role_permission.role_id = role.id
                AND (role_permission.status IS NULL OR role_permission.status = 'ACTIVE')
               JOIN sys_permission permission
                 ON permission.id = role_permission.permission_id
               CROSS JOIN constants c
               WHERE tenant.tenant_kind = 'PLATFORM'
                 AND role.code IN ('TENANT_ADMIN', 'ENTERPRISE_ADMIN', 'ORG_ADMIN')
                 AND permission.code = ANY(c.completions_permission_codes)
           )
    UNION ALL
    SELECT 'final indexes complete',
           'cleanup',
           'V235',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.final_index_names) AS expected(index_name)
               WHERE to_regclass(expected.index_name) IS NULL
           )
    UNION ALL
    SELECT 'obsolete indexes removed',
           'cleanup',
           'V235',
           (
               SELECT COUNT(*)
               FROM constants c
               CROSS JOIN unnest(c.removed_index_names) AS removed(index_name)
               WHERE to_regclass(removed.index_name) IS NOT NULL
           )
    UNION ALL
    SELECT 'MCP/Skill Hub scope constraints allow only hub scopes',
           'cleanup',
           'V235',
           (
               SELECT CASE
                          WHEN (
                              SELECT COUNT(*)
                              FROM pg_constraint pc
                              WHERE pc.conrelid IN (
                                        to_regclass('capability_mcp_hub'),
                                        to_regclass('capability_skill_hub')
                                    )
                                AND pc.conname IN ('ck_mcp_hub_scope_kind', 'ck_skill_hub_scope_kind')
                                AND pc.contype = 'c'
                                AND pg_get_constraintdef(pc.oid) ILIKE '%PLATFORM%'
                                AND pg_get_constraintdef(pc.oid) ILIKE '%ENTERPRISE%'
                                AND pg_get_constraintdef(pc.oid) NOT ILIKE '%ORGANIZATION%'
                                AND pg_get_constraintdef(pc.oid) NOT ILIKE '%TENANT%'
                          ) = 2 THEN 0::bigint
                          ELSE 1::bigint
                      END
           )
)
SELECT check_name,
       category,
       expected_after,
       violations,
       CASE WHEN violations = 0 THEN 'PASS' ELSE 'FAIL' END AS status
FROM checks
ORDER BY category, expected_after, check_name;

-- ------------------------------------------------------------
-- Result set 2: dangling reference checks
-- Active children pointing to missing or logically deleted parents.
-- ------------------------------------------------------------
SELECT '01_instance_session' AS section,
       reference_name,
       dangling_count,
       'V235'::text AS expected_after,
       CASE WHEN dangling_count = 0 THEN 'PASS' ELSE 'FAIL' END AS status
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

SELECT '02_model_completions' AS section,
       reference_name,
       dangling_count,
       'V235'::text AS expected_after,
       CASE WHEN dangling_count = 0 THEN 'PASS' ELSE 'FAIL' END AS status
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

SELECT '03_application_project' AS section,
       reference_name,
       dangling_count,
       'V235'::text AS expected_after,
       CASE WHEN dangling_count = 0 THEN 'PASS' ELSE 'FAIL' END AS status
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

SELECT '04_capability_hub_cli' AS section,
       reference_name,
       dangling_count,
       'V235'::text AS expected_after,
       CASE WHEN dangling_count = 0 THEN 'PASS' ELSE 'FAIL' END AS status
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
    UNION ALL
    SELECT 'capability_cli_hub.source_cli_id -> capability_cli',
           COUNT(*)
    FROM capability_cli_hub child
    LEFT JOIN capability_cli parent ON parent.id = child.source_cli_id
    WHERE child.delete_flag = 0
      AND child.source_cli_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_cli.hub_cli_id -> capability_cli_hub',
           COUNT(*)
    FROM capability_cli child
    LEFT JOIN capability_cli_hub parent ON parent.id = child.hub_cli_id
    WHERE child.delete_flag = 0
      AND child.hub_cli_id IS NOT NULL
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
    UNION ALL
    SELECT 'capability_cli_follow.hub_cli_id -> capability_cli_hub',
           COUNT(*)
    FROM capability_cli_follow child
    LEFT JOIN capability_cli_hub parent ON parent.id = child.hub_cli_id
    WHERE child.delete_flag = 0
      AND (parent.id IS NULL OR parent.delete_flag <> 0)
) checks
ORDER BY reference_name;

SELECT '05_document' AS section,
       reference_name,
       dangling_count,
       'V235'::text AS expected_after,
       CASE WHEN dangling_count = 0 THEN 'PASS' ELSE 'FAIL' END AS status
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
-- Result set 3: diagnostics for review (not pass/fail constraints)
-- ------------------------------------------------------------
SELECT 'diagnostic_scope_distribution' AS section,
       resource_type,
       COALESCE(owner_scope, '<null>') AS owner_scope,
       COUNT(*) AS row_count
FROM (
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
) scoped_rows
GROUP BY resource_type, owner_scope
ORDER BY resource_type, owner_scope;

SELECT 'diagnostic_active_completions_without_business_type' AS section,
       completion.tenant_id,
       COUNT(*) AS row_count,
       string_agg(completion.id::text, ',' ORDER BY completion.id) AS ids
FROM agent_completions completion
WHERE completion.delete_flag = 0
  AND (completion.business_type IS NULL OR btrim(completion.business_type) = '')
GROUP BY completion.tenant_id
ORDER BY completion.tenant_id;

SELECT 'diagnostic_cli_permission_catalog' AS section,
       permission.id,
       permission.code,
       permission.name,
       permission.type,
       permission.parent_id,
       permission.sort,
       permission.status
FROM sys_permission permission
WHERE permission.code = ANY (
    ARRAY['capability:cli:publish', 'capability:cli:install']
)
ORDER BY permission.sort, permission.id;

SELECT 'diagnostic_archived_legacy_platform_model_resources' AS section,
       resource_type,
       owner_scope,
       COUNT(*) AS row_count
FROM (
    SELECT 'agent_model_provider' AS resource_type, owner_scope, delete_flag
    FROM agent_model_provider
    UNION ALL
    SELECT 'agent_model_route', owner_scope, delete_flag
    FROM agent_model_route
    UNION ALL
    SELECT 'agent_api_key', owner_scope, delete_flag
    FROM agent_api_key
    UNION ALL
    SELECT 'agent_instance', owner_scope, delete_flag
    FROM agent_instance
) rows_with_scope
WHERE delete_flag <> 0
  AND owner_scope NOT IN ('USER', 'ENTERPRISE')
GROUP BY resource_type, owner_scope
ORDER BY resource_type, owner_scope;
