-- Unify cloud and desktop approvals in one table.

ALTER TABLE agent_tool_approval
    ADD COLUMN IF NOT EXISTS source VARCHAR(16) NOT NULL DEFAULT 'CLOUD',
    ADD COLUMN IF NOT EXISTS executor VARCHAR(16) NOT NULL DEFAULT 'BACKEND',
    ADD COLUMN IF NOT EXISTS device_id BIGINT,
    ADD COLUMN IF NOT EXISTS scope VARCHAR(16),
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITHOUT TIME ZONE,
    ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP WITHOUT TIME ZONE;

CREATE INDEX IF NOT EXISTS idx_tool_approval_device
    ON agent_tool_approval (device_id, status)
    WHERE delete_flag = 0;

CREATE INDEX IF NOT EXISTS idx_tool_approval_source
    ON agent_tool_approval (source, status, session_id)
    WHERE delete_flag = 0;
