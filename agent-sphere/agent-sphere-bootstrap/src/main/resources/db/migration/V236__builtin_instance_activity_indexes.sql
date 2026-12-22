-- Indexes supporting built-in instance activity pagination and router session lookups.

CREATE INDEX IF NOT EXISTS idx_work_item_agent_priority
    ON agent_work_item (super_agent_id, priority, id)
    WHERE delete_flag = false;

CREATE INDEX IF NOT EXISTS idx_session_router_thread
    ON agent_session (super_agent_id, thread_id, session_type, status)
    WHERE delete_flag = 0 AND session_type = 'ROUTER';

CREATE INDEX IF NOT EXISTS idx_session_group_router_thread
    ON agent_session (thread_id, tenant_id, session_type, status)
    WHERE delete_flag = 0 AND session_type = 'GROUP_ROUTER';
