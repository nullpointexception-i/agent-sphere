-- V223: async sub-agent runs, persisted child conversation, and durable parent reports

ALTER TABLE agent_sub_agent_run
    ADD COLUMN IF NOT EXISTS group_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS task_key VARCHAR(100),
    ADD COLUMN IF NOT EXISTS result_text TEXT,
    ADD COLUMN IF NOT EXISTS error_category VARCHAR(64),
    ADD COLUMN IF NOT EXISTS error_message TEXT,
    ADD COLUMN IF NOT EXISTS duration_ms BIGINT,
    ADD COLUMN IF NOT EXISTS truncated BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_subrun_group
    ON agent_sub_agent_run (group_id)
    WHERE group_id IS NOT NULL AND delete_flag = 0;
CREATE INDEX IF NOT EXISTS idx_subrun_status
    ON agent_sub_agent_run (session_id, status)
    WHERE delete_flag = 0;

CREATE TABLE IF NOT EXISTS agent_sub_agent_run_message (
    id                  BIGSERIAL PRIMARY KEY,
    sub_agent_run_id    BIGINT       NOT NULL,
    seq                 INTEGER      NOT NULL,
    role                VARCHAR(20)  NOT NULL,
    content             TEXT,
    tool_calls_payload     TEXT,
    tool_call_id        VARCHAR(128),
    reasoning_content   TEXT,
    status              VARCHAR(24)  NOT NULL DEFAULT 'ACTIVE',
    remark              VARCHAR(512),
    delete_flag         SMALLINT     NOT NULL DEFAULT 0,
    tenant_id           BIGINT       NOT NULL DEFAULT 0,
    created_by          VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by          VARCHAR(64)  NOT NULL DEFAULT '',
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_subrun_message_seq
    ON agent_sub_agent_run_message (sub_agent_run_id, seq)
    WHERE delete_flag = 0;
CREATE INDEX IF NOT EXISTS idx_subrun_message_run
    ON agent_sub_agent_run_message (sub_agent_run_id, delete_flag);

CREATE TABLE IF NOT EXISTS agent_sub_agent_report (
    id                      BIGSERIAL PRIMARY KEY,
    report_id               VARCHAR(64)  NOT NULL,
    tenant_id               BIGINT       NOT NULL DEFAULT 0,
    parent_session_id       BIGINT       NOT NULL,
    parent_run_id           BIGINT,
    parent_sub_agent_run_id BIGINT,
    sub_agent_run_id        BIGINT,
    group_id                VARCHAR(64),
    kind                    VARCHAR(24)  NOT NULL DEFAULT 'subagent',
    status                  VARCHAR(24)  NOT NULL,
    payload_json            TEXT         NOT NULL,
    delivery_status         VARCHAR(16)  NOT NULL DEFAULT 'PENDING',
    attempts                INTEGER      NOT NULL DEFAULT 0,
    last_error              TEXT,
    delivered_at            TIMESTAMP,
    remark                  VARCHAR(512),
    delete_flag             SMALLINT     NOT NULL DEFAULT 0,
    created_by              VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by              VARCHAR(64)  NOT NULL DEFAULT '',
    created_at              TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_subagent_report_report_id
    ON agent_sub_agent_report (report_id);
CREATE INDEX IF NOT EXISTS idx_subagent_report_pending
    ON agent_sub_agent_report (delivery_status, id)
    WHERE delete_flag = 0;
CREATE INDEX IF NOT EXISTS idx_subagent_report_session
    ON agent_sub_agent_report (parent_session_id, delete_flag);
CREATE INDEX IF NOT EXISTS idx_subagent_report_run
    ON agent_sub_agent_report (sub_agent_run_id);
