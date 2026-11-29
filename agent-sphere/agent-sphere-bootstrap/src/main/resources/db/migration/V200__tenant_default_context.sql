-- V200: make the tenant default model practical for long contexts and reasoning.
-- Tenant providers use the same /v1 endpoint as the working personal provider.
-- 256k input + 32k output keeps the reasoning "high" level feasible.

UPDATE agent_system_config
SET config_value = replace(
        replace(
            replace(config_value,
                '"baseUrl":"https://api.deepseek.com"',
                '"baseUrl":"https://api.deepseek.com/v1"'),
            '"maxInputTokens":128000', '"maxInputTokens":256000'),
        '"maxOutputTokens":4096', '"maxOutputTokens":32000')
WHERE config_key = 'tenant.resource-template';

UPDATE agent_model_provider
SET base_url = 'https://api.deepseek.com/v1'
WHERE owner_scope = 'TENANT'
  AND name = 'Tenant Default Provider'
  AND base_url = 'https://api.deepseek.com';

UPDATE agent_model_route r
SET max_input_tokens = 256000,
    max_output_tokens = 32000
FROM agent_model_provider p
WHERE r.provider_id = p.id
  AND p.owner_scope = 'TENANT'
  AND p.name = 'Tenant Default Provider'
  AND r.owner_scope = 'TENANT'
  AND r.model_name = 'deepseek-flash';
