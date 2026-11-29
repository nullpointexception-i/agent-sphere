-- ============================================================
-- V202: desktop local tools (shell / computer / media)
-- ============================================================

CREATE TABLE IF NOT EXISTS agent_local_tool (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       BIGINT,
    runtime_id      BIGINT NOT NULL,
    name            VARCHAR(64) NOT NULL,
    display_name    VARCHAR(128),
    description     TEXT,
    version         VARCHAR(32) NOT NULL,
    risk            VARCHAR(16) NOT NULL DEFAULT 'WRITE',
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    async           BOOLEAN NOT NULL DEFAULT FALSE,
    platforms       JSONB,
    input_schema    JSONB,
    output_schema   JSONB,
    requirements    JSONB,
    max_timeout_sec INT,
    status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    remark          VARCHAR(500),
    delete_flag     BOOLEAN NOT NULL DEFAULT FALSE,
    created_by      VARCHAR(64),
    updated_by      VARCHAR(64),
    created_at      TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP WITHOUT TIME ZONE
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_agent_local_tool_runtime_name
    ON agent_local_tool (runtime_id, name)
    WHERE delete_flag = FALSE;

CREATE INDEX IF NOT EXISTS idx_agent_local_tool_runtime
    ON agent_local_tool (runtime_id, enabled)
    WHERE delete_flag = FALSE;

CREATE TABLE IF NOT EXISTS agent_local_tool_run (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       BIGINT,
    runtime_id      BIGINT NOT NULL,
    tool_id         BIGINT NOT NULL,
    session_id      BIGINT,
    run_id          BIGINT,
    call_id         VARCHAR(128),
    status          VARCHAR(32) NOT NULL DEFAULT 'QUEUED',
    arguments       JSONB,
    result          JSONB,
    summary         TEXT,
    remark          VARCHAR(500),
    error_code      VARCHAR(64),
    error_message   VARCHAR(1000),
    job_id          VARCHAR(128),
    progress        INT NOT NULL DEFAULT 0,
    lease_token     VARCHAR(64),
    started_at      TIMESTAMP WITHOUT TIME ZONE,
    finished_at     TIMESTAMP WITHOUT TIME ZONE,
    delete_flag     BOOLEAN NOT NULL DEFAULT FALSE,
    created_by      VARCHAR(64),
    updated_by      VARCHAR(64),
    created_at      TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP WITHOUT TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_agent_local_tool_run_session
    ON agent_local_tool_run (session_id, created_at DESC)
    WHERE delete_flag = FALSE;

CREATE INDEX IF NOT EXISTS idx_agent_local_tool_run_job
    ON agent_local_tool_run (job_id)
    WHERE delete_flag = FALSE AND job_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_agent_local_tool_run_status
    ON agent_local_tool_run (status, updated_at)
    WHERE delete_flag = FALSE;
