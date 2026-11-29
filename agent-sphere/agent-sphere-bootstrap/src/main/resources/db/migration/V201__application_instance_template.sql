-- V201: application instance template fields and MCP capability keys.

ALTER TABLE biz_application_instance
    ADD COLUMN IF NOT EXISTS system_prompt        TEXT,
    ADD COLUMN IF NOT EXISTS capability_specs     JSONB,
    ADD COLUMN IF NOT EXISTS instance_config      JSONB,
    ADD COLUMN IF NOT EXISTS template_instance_id BIGINT;

ALTER TABLE capability_mcp
    ADD COLUMN IF NOT EXISTS capability_key VARCHAR(64);

-- Legacy table: delete_flag is SMALLINT (0/1), not BOOLEAN.
CREATE INDEX IF NOT EXISTS idx_capability_mcp_key
    ON capability_mcp (tenant_id, capability_key)
    WHERE delete_flag = 0 AND capability_key IS NOT NULL;
