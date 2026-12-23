-- Scene instance ownership hardening.
-- Re-apply the latest binding (including soft-deleted bindings) so legacy rows that
-- were created before V2 and later re-bound keep a consistent scene owner, then hide
-- any remaining APPLICATION-business-type legacy rows that no longer have a binding.
UPDATE public.agent_instance i
SET usage_kind = 'SCENE',
    managed_application_id = COALESCE(b.application_id, i.managed_application_id),
    managed_scene_id = COALESCE(b.scene_id, i.managed_scene_id)
FROM (
    SELECT DISTINCT ON (instance_id) instance_id, application_id, scene_id
    FROM public.biz_application_instance
    ORDER BY instance_id, delete_flag ASC, id DESC
) b
WHERE i.id = b.instance_id;

UPDATE public.agent_instance
SET usage_kind = 'SCENE'
WHERE business_type = 'APPLICATION'
  AND usage_kind <> 'SCENE';
