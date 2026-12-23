-- Document and task query indexes for paginated instance/session/task views.
CREATE INDEX IF NOT EXISTS idx_agent_document_instance_creator
    ON public.agent_document (instance_id, created_by, updated_at DESC)
    WHERE delete_flag = 0;

CREATE INDEX IF NOT EXISTS idx_agent_document_session_updated
    ON public.agent_document (session_id, updated_at DESC)
    WHERE delete_flag = 0;

CREATE INDEX IF NOT EXISTS idx_agent_task_tenant_instance_created
    ON public.agent_task (tenant_id, instance_id, created_at DESC)
    WHERE delete_flag = 0;

CREATE INDEX IF NOT EXISTS idx_agent_task_tenant_creator_created
    ON public.agent_task (tenant_id, created_by, created_at DESC)
    WHERE delete_flag = 0;

CREATE INDEX IF NOT EXISTS idx_agent_task_automation_creator_created
    ON public.agent_task_automation (tenant_id, created_by, created_at DESC)
    WHERE delete_flag = 0;
