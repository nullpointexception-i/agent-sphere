-- V217: session-wide compaction context (summary + recent tail), independent of runs.

CREATE TABLE IF NOT EXISTS agent_session_context (
    session_id    BIGINT PRIMARY KEY,
    tenant_id     BIGINT       NOT NULL DEFAULT 0,
    summary       TEXT,
    tail_json     TEXT,
    anchor_index  INTEGER      NOT NULL DEFAULT 0,
    anchor_run_id BIGINT,
    version       BIGINT       NOT NULL DEFAULT 0,
    delete_flag   BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by    VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by    VARCHAR(64)  NOT NULL DEFAULT '',
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
