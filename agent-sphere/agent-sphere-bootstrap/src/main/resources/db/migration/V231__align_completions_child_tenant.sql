-- V231: align completions child rows with their parent completion tenant.
-- Historical external calls ran without a request tenant scope and could be
-- stored with tenant_id = 0; prompts created across a multi-tenant view could
-- similarly diverge. Repair only mismatched child rows.

UPDATE agent_completions_prompt prompt
SET tenant_id = completion.tenant_id
FROM agent_completions completion
WHERE prompt.completions_id = completion.id
  AND COALESCE(prompt.tenant_id, 0) <> COALESCE(completion.tenant_id, 0);

UPDATE agent_completions_call call_record
SET tenant_id = completion.tenant_id
FROM agent_completions completion
WHERE call_record.completions_id = completion.id
  AND COALESCE(call_record.tenant_id, 0) <> COALESCE(completion.tenant_id, 0);
