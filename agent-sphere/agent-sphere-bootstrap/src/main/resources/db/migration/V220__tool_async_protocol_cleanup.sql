-- V220: split callback-driven tool execution into synchronous internal waits and explicit background tasks.

ALTER TABLE agent_background_job
    ADD COLUMN IF NOT EXISTS delivery_mode VARCHAR(16) NOT NULL DEFAULT 'BACKGROUND';

ALTER TABLE agent_run
    ADD COLUMN IF NOT EXISTS prompt_source VARCHAR(24) NOT NULL DEFAULT 'USER';

CREATE INDEX IF NOT EXISTS idx_run_prompt_source
    ON agent_run (prompt_source)
    WHERE delete_flag = 0;

-- The async tool protocol is replaced without compatibility: terminate outstanding legacy background
-- jobs, suppress pending background notifications, and cancel legacy job waits/suspensions so no
-- historical waiter can resurrect after the cutover.
UPDATE agent_background_job
SET status = 'INTERRUPTED',
    finished_at = CURRENT_TIMESTAMP,
    error_code = 'PROTOCOL_CUTOVER',
    error_message = 'Interrupted by async tool protocol cutover',
    result_summary = 'Interrupted by async tool protocol cutover',
    updated_at = CURRENT_TIMESTAMP
WHERE status = 'RUNNING'
  AND delete_flag = FALSE;

UPDATE agent_session_notification
SET status = 'SUPPRESSED',
    remark = 'Suppressed by async tool protocol cutover',
    updated_at = CURRENT_TIMESTAMP
WHERE status IN ('PENDING', 'DISPATCHED');

UPDATE agent_pending_wait
SET status = 'CANCELLED',
    updated_at = CURRENT_TIMESTAMP
WHERE kind = 'JOB'
  AND status IN ('WAITING', 'READY', 'PENDING');

UPDATE agent_run_suspension
SET state = 'CLOSED_CANCELLED',
    close_reason = 'async tool protocol cutover',
    updated_at = CURRENT_TIMESTAMP
WHERE kind = 'JOB'
  AND state IN ('PREPARING', 'PARKED', 'CLAIMED');

UPDATE agent_run
SET status = 'FAILED',
    execution_phase = 'TERMINAL',
    active_suspension_id = NULL,
    execution_owner = NULL,
    execution_lease_until = NULL,
    error_message = 'Async tool protocol cutover',
    updated_at = CURRENT_TIMESTAMP
WHERE status IN ('WAITING', 'AWAITING_USER')
  AND active_suspension_id IN (
      SELECT id FROM agent_run_suspension
      WHERE kind = 'JOB' AND close_reason = 'async tool protocol cutover'
  );
