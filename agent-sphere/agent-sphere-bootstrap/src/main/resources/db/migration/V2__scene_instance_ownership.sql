-- Distinguish ordinary assistant instances from application-scene managed instances.
ALTER TABLE public.agent_instance
    ADD COLUMN IF NOT EXISTS usage_kind character varying(16) DEFAULT 'ASSISTANT' NOT NULL,
    ADD COLUMN IF NOT EXISTS managed_application_id bigint,
    ADD COLUMN IF NOT EXISTS managed_scene_id bigint;

-- Every instance referenced by a scene binding becomes scene-owned, including historical
-- bindings of soft-deleted scenes/applications. Prefer the most recent active binding.
UPDATE public.agent_instance i
SET usage_kind = 'SCENE',
    managed_application_id = b.application_id,
    managed_scene_id = b.scene_id
FROM (
    SELECT DISTINCT ON (instance_id) instance_id, application_id, scene_id
    FROM public.biz_application_instance
    ORDER BY instance_id, delete_flag ASC, id DESC
) b
WHERE i.id = b.instance_id;

CREATE INDEX IF NOT EXISTS idx_instance_usage_kind
    ON public.agent_instance (usage_kind, owner_scope, tenant_id, instance_role, status)
    WHERE delete_flag = 0;

-- Application-scene sessions are addressed by scene and creator.
ALTER TABLE public.agent_session
    ADD COLUMN IF NOT EXISTS scene_id bigint;

-- Backfill existing scene sessions from their context_data metadata.
UPDATE public.agent_session
SET scene_id = (context_data ->> 'sceneId')::bigint
WHERE scene_id IS NULL
  AND context_data IS NOT NULL
  AND (context_data ->> 'sceneId') ~ '^[0-9]{1,18}$';

CREATE INDEX IF NOT EXISTS idx_session_scene_owner
    ON public.agent_session (scene_id, created_by, session_type, status)
    WHERE delete_flag = 0;
