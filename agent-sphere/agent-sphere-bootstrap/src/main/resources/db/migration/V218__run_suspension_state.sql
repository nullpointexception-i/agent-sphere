-- V218: explicit run execution phase, run suspension aggregate and condition states.

ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS execution_phase VARCHAR(24);
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS active_suspension_id BIGINT;
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS execution_fence BIGINT NOT NULL DEFAULT 0;
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS execution_owner VARCHAR(128);
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS execution_lease_until TIMESTAMP;

CREATE TABLE IF NOT EXISTS agent_run_suspension (
    id                 BIGSERIAL PRIMARY KEY,
    tenant_id          BIGINT       NOT NULL DEFAULT 0,
    session_id         BIGINT       NOT NULL,
    run_id             BIGINT       NOT NULL,
    generation         BIGINT       NOT NULL DEFAULT 0,
    loop_no            INTEGER      NOT NULL DEFAULT 0,
    kind               VARCHAR(24)  NOT NULL,
    resume_action      VARCHAR(32)  NOT NULL,
    state              VARCHAR(24)  NOT NULL,
    trigger_wait_id    BIGINT,
    resume_payload     TEXT,
    resume_result_ref  TEXT,
    lease_owner        VARCHAR(128),
    lease_until        TIMESTAMP,
    attempts           INTEGER      NOT NULL DEFAULT 0,
    last_error         VARCHAR(500),
    close_reason       VARCHAR(255),
    version            BIGINT       NOT NULL DEFAULT 0,
    delete_flag        BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by         VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by         VARCHAR(64)  NOT NULL DEFAULT '',
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_run_suspension_open
    ON agent_run_suspension (run_id)
    WHERE delete_flag = FALSE AND state IN ('PREPARING', 'PARKED', 'CLAIMED');
CREATE INDEX IF NOT EXISTS idx_run_suspension_state
    ON agent_run_suspension (state, lease_until, id)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_run_suspension_run
    ON agent_run_suspension (run_id, id DESC)
    WHERE delete_flag = FALSE;

ALTER TABLE agent_pending_wait ADD COLUMN IF NOT EXISTS suspension_id BIGINT;
ALTER TABLE agent_pending_wait ADD COLUMN IF NOT EXISTS outcome VARCHAR(32);
ALTER TABLE agent_pending_wait ADD COLUMN IF NOT EXISTS result_json TEXT;
ALTER TABLE agent_pending_wait ADD COLUMN IF NOT EXISTS ready_at TIMESTAMP;

UPDATE agent_pending_wait SET status = 'WAITING' WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_pending_wait_suspension_status
    ON agent_pending_wait (suspension_id, status, id)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_pending_wait_status_ready
    ON agent_pending_wait (status, ready_at, id)
    WHERE delete_flag = FALSE;
