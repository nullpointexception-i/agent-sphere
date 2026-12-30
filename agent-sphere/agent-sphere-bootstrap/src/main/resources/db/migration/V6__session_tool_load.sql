-- Session-level persistence for tools activated through the unified tool library.
CREATE TABLE IF NOT EXISTS agent_session_tool_load (
    session_id       BIGINT NOT NULL,
    tenant_id        BIGINT NOT NULL DEFAULT 0,
    tool_id          VARCHAR(512) NOT NULL,
    tool_name        VARCHAR(255),
    group_id         VARCHAR(255),
    loaded_by_run_id BIGINT,
    loaded_at        TIMESTAMP NOT NULL DEFAULT now(),
    expires_at       TIMESTAMP,
    created_by       VARCHAR(100),
    updated_by       VARCHAR(100),
    created_at       TIMESTAMP NOT NULL DEFAULT now(),
    updated_at       TIMESTAMP NOT NULL DEFAULT now(),
    PRIMARY KEY (session_id, tool_id)
);

CREATE INDEX IF NOT EXISTS idx_session_tool_load_expire
    ON agent_session_tool_load (expires_at);

CREATE INDEX IF NOT EXISTS idx_session_tool_load_tenant_session
    ON agent_session_tool_load (tenant_id, session_id);
