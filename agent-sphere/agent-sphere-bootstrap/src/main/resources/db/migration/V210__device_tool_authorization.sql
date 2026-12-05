-- Device-level authorization for executing local tools without per-call approval.
ALTER TABLE agent_device
    ADD COLUMN IF NOT EXISTS tool_authorization VARCHAR(16) NOT NULL DEFAULT 'PROMPT';
