-- Periodic agent automations: XXL-JOB style job definitions, trigger logs and schedule lock row.

CREATE TABLE IF NOT EXISTS agent_task_automation (
    id                   BIGSERIAL PRIMARY KEY,
    tenant_id            BIGINT NOT NULL DEFAULT 0,
    session_id           BIGINT NOT NULL,
    instance_id          BIGINT NOT NULL,
    name                 VARCHAR(120) NOT NULL,
    prompt               TEXT NOT NULL,
    cron                 VARCHAR(120) NOT NULL,
    timezone             VARCHAR(64) NOT NULL DEFAULT 'Asia/Shanghai',
    status               VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    misfire_policy       VARCHAR(16) NOT NULL DEFAULT 'SKIP',
    block_policy         VARCHAR(16) NOT NULL DEFAULT 'SKIP',
    max_runs             INTEGER,
    fire_count           INTEGER NOT NULL DEFAULT 0,
    end_at               TIMESTAMP,
    next_fire_at         TIMESTAMP,
    last_fire_at         TIMESTAMP,
    last_run_id          BIGINT,
    last_error           VARCHAR(500),
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    remark               VARCHAR(500),
    delete_flag          SMALLINT NOT NULL DEFAULT 0,
    created_by           VARCHAR(100),
    updated_by           VARCHAR(100),
    created_at           TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_automation_due
    ON agent_task_automation (status, next_fire_at);
CREATE INDEX IF NOT EXISTS idx_task_automation_session
    ON agent_task_automation (session_id, status);
CREATE INDEX IF NOT EXISTS idx_task_automation_tenant
    ON agent_task_automation (tenant_id, status);

CREATE TABLE IF NOT EXISTS agent_task_automation_log (
    id                BIGSERIAL PRIMARY KEY,
    tenant_id         BIGINT NOT NULL DEFAULT 0,
    automation_id     BIGINT NOT NULL,
    session_id        BIGINT NOT NULL,
    scheduled_fire_at TIMESTAMP NOT NULL,
    actual_fire_at    TIMESTAMP,
    status            VARCHAR(16) NOT NULL,
    run_id            BIGINT,
    error_message     VARCHAR(500),
    duration_ms       INTEGER,
    created_at        TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_task_automation_log_fire
    ON agent_task_automation_log (automation_id, scheduled_fire_at);
CREATE INDEX IF NOT EXISTS idx_task_automation_log_automation
    ON agent_task_automation_log (automation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_automation_log_session
    ON agent_task_automation_log (session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_automation_log_run
    ON agent_task_automation_log (run_id);
