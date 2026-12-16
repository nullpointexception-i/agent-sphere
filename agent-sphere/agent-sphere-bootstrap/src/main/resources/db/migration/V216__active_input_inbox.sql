-- V216: active-run input inbox, per-layer input mode preference and Timeline reference.

ALTER TABLE agent_instance ADD COLUMN IF NOT EXISTS active_input_mode VARCHAR(16);
ALTER TABLE agent_session ADD COLUMN IF NOT EXISTS active_input_mode VARCHAR(16);
ALTER TABLE agent_timeline ADD COLUMN IF NOT EXISTS ref_input_message_id BIGINT;
CREATE INDEX IF NOT EXISTS idx_timeline_ref_input
    ON agent_timeline (ref_input_message_id)
    WHERE ref_input_message_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS agent_user_preference (
    id                 BIGSERIAL PRIMARY KEY,
    tenant_id          BIGINT       NOT NULL DEFAULT 0,
    user_id            BIGINT       NOT NULL,
    active_input_mode  VARCHAR(16),
    status             VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
    remark             VARCHAR(512),
    delete_flag        BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by         VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by         VARCHAR(64)  NOT NULL DEFAULT '',
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_user_preference_user
    ON agent_user_preference (user_id)
    WHERE delete_flag = FALSE;

CREATE TABLE IF NOT EXISTS agent_input_message (
    id                   BIGSERIAL PRIMARY KEY,
    message_id           VARCHAR(64)  NOT NULL,
    tenant_id            BIGINT       NOT NULL DEFAULT 0,
    session_id           BIGINT       NOT NULL,
    anchor_run_id        BIGINT,
    consumed_run_id      BIGINT,
    source               VARCHAR(16)  NOT NULL DEFAULT 'USER',
    mode                 VARCHAR(16)  NOT NULL,
    status               VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    enqueued_seq         BIGINT       NOT NULL,
    content              TEXT         NOT NULL,
    attachments          TEXT,
    model_route_id       BIGINT,
    reasoning_effort     VARCHAR(16),
    run_mode             VARCHAR(16),
    device_connection_id BIGINT,
    no_clarification     BOOLEAN,
    timeline_seq         BIGINT,
    consumed_boundary    BIGINT,
    claim_expires_at     TIMESTAMP,
    attempts             INTEGER      NOT NULL DEFAULT 0,
    error_message        VARCHAR(500),
    remark               VARCHAR(512),
    delete_flag          BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by           VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by           VARCHAR(64)  NOT NULL DEFAULT '',
    created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_input_message_message_id
    ON agent_input_message (message_id)
    WHERE delete_flag = FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS uk_input_message_session_seq
    ON agent_input_message (session_id, enqueued_seq)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_input_message_session_status_seq
    ON agent_input_message (session_id, status, enqueued_seq)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_input_message_status_claim
    ON agent_input_message (status, claim_expires_at)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_input_message_consumed_run
    ON agent_input_message (consumed_run_id)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_input_message_timeline
    ON agent_input_message (session_id, timeline_seq)
    WHERE delete_flag = FALSE;
