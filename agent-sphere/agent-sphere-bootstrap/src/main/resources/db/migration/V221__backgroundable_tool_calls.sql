-- V221: allow running callback tools to move from synchronous wait to background observation.

ALTER TABLE agent_tool_call_record
    ADD COLUMN IF NOT EXISTS background_task BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE agent_background_job
    ADD COLUMN IF NOT EXISTS backgrounded_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_background_job_run_call
    ON agent_background_job (run_id, call_id)
    WHERE delete_flag = FALSE;
