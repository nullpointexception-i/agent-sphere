-- V213: asynchronous background jobs for callback-driven tools (browser / desktop local tools)

CREATE TABLE IF NOT EXISTS agent_background_job (
    id                  BIGSERIAL PRIMARY KEY,
    job_id              VARCHAR(64)  NOT NULL,
    tenant_id           BIGINT       NOT NULL DEFAULT 0,
    session_id          BIGINT       NOT NULL,
    run_id              BIGINT       NOT NULL,
    call_id             VARCHAR(128) NOT NULL,
    tool_name           VARCHAR(128) NOT NULL,
    display_name_cn     VARCHAR(255),
    display_name_en     VARCHAR(255),
    channel             VARCHAR(32)  NOT NULL,
    connection_id       BIGINT,
    device_id           BIGINT,
    tool_id             BIGINT,
    arguments_json      TEXT,
    recovery_json       TEXT,
    status              VARCHAR(24)  NOT NULL DEFAULT 'RUNNING',
    result_json         TEXT,
    result_summary      TEXT,
    error_code          VARCHAR(64),
    error_message       TEXT,
    deadline_at         TIMESTAMP,
    started_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at         TIMESTAMP,
    cancel_requested_at TIMESTAMP,
    owner_instance      VARCHAR(128),
    notification_id     VARCHAR(64),
    attempts            INTEGER      NOT NULL DEFAULT 0,
    last_error          TEXT,
    remark              VARCHAR(512),
    delete_flag         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by          VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by          VARCHAR(64)  NOT NULL DEFAULT '',
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_background_job_job_id
    ON agent_background_job (job_id);
CREATE INDEX IF NOT EXISTS idx_background_job_session_status
    ON agent_background_job (session_id, status)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_background_job_status_deadline
    ON agent_background_job (status, deadline_at)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_background_job_owner
    ON agent_background_job (owner_instance, status)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_background_job_run
    ON agent_background_job (run_id)
    WHERE delete_flag = FALSE;

CREATE TABLE IF NOT EXISTS agent_session_notification (
    id                  BIGSERIAL PRIMARY KEY,
    notification_id     VARCHAR(64)  NOT NULL,
    tenant_id           BIGINT       NOT NULL DEFAULT 0,
    session_id          BIGINT       NOT NULL,
    source_type         VARCHAR(32)  NOT NULL,
    source_id           VARCHAR(64)  NOT NULL,
    payload_json        TEXT         NOT NULL,
    status              VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    delivered_at        TIMESTAMP,
    remark              VARCHAR(512),
    delete_flag         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by          VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by          VARCHAR(64)  NOT NULL DEFAULT '',
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_session_notification_id
    ON agent_session_notification (notification_id);
CREATE UNIQUE INDEX IF NOT EXISTS uk_session_notification_source
    ON agent_session_notification (source_type, source_id)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_session_notification_session_status
    ON agent_session_notification (session_id, status)
    WHERE delete_flag = FALSE;

ALTER TABLE agent_timeline ADD COLUMN IF NOT EXISTS ref_job_id VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS uk_timeline_job_ref
    ON agent_timeline (ref_job_id)
    WHERE ref_job_id IS NOT NULL AND delete_flag = 0;
