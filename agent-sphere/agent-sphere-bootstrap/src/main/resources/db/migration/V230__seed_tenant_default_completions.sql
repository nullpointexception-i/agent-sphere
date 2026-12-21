-- V230: seed default Completions in the tenant resource template.
-- Copy missing completions descriptors from user.resource-template so new
-- enterprises and organizations receive the same default capability set.
-- Existing tenant template items and customized entries are preserved.

UPDATE agent_system_config target
SET config_value = merged.value,
    updated_at = NOW()
FROM (
    SELECT jsonb_agg(item ORDER BY sort_key)::text AS value
    FROM (
        SELECT existing.elem AS item,
               existing.ordinality AS sort_key
        FROM agent_system_config target_cfg,
             LATERAL jsonb_array_elements(target_cfg.config_value::jsonb)
                 WITH ORDINALITY AS existing(elem, ordinality)
        WHERE target_cfg.config_key = 'tenant.resource-template'
          AND target_cfg.delete_flag = 0
        UNION ALL
        SELECT source_elem.elem AS item,
               1000 + source_elem.ordinality AS sort_key
        FROM agent_system_config source_cfg,
             LATERAL jsonb_array_elements(source_cfg.config_value::jsonb)
                 WITH ORDINALITY AS source_elem(elem, ordinality)
        WHERE source_cfg.config_key = 'user.resource-template'
          AND source_cfg.delete_flag = 0
          AND source_elem.elem->>'type' = 'completions'
          AND source_elem.elem->>'businessType' IN (
              'resume_parse',
              'five_dim_match',
              'outreach',
              'nl_search',
              'org_collect',
              'recommend_reason',
              'interview_questions',
              'profile_generate'
          )
          AND NOT EXISTS (
              SELECT 1
              FROM agent_system_config target_cfg,
                   LATERAL jsonb_array_elements(target_cfg.config_value::jsonb) AS existing_check(elem)
              WHERE target_cfg.config_key = 'tenant.resource-template'
                AND target_cfg.delete_flag = 0
                AND existing_check.elem->>'type' = 'completions'
                AND (
                    existing_check.elem->>'businessType' = source_elem.elem->>'businessType'
                    OR existing_check.elem->>'name' = source_elem.elem->>'name'
                )
          )
    ) merged_items
) merged
WHERE target.config_key = 'tenant.resource-template'
  AND target.delete_flag = 0
  AND target.config_value IS NOT NULL
  AND jsonb_typeof(target.config_value::jsonb) = 'array';
