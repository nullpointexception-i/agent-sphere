-- Document folders and comments are scoped to one tenant as well as one user.
-- 1) Legacy rows created before tenant isolation belonged to the default tenant (2).
UPDATE public.agent_document
SET tenant_id = 2
WHERE tenant_id = 0;

UPDATE public.agent_document_folder
SET tenant_id = 2
WHERE tenant_id = 0;

UPDATE public.agent_document_comment
SET tenant_id = 2
WHERE tenant_id = 0;

-- 2) A user may own one system root folder per tenant (previously the index was owner-only,
--    which prevented a separate "instance documents" root in each tenant).
DROP INDEX IF EXISTS public.uk_doc_folder_system;
CREATE UNIQUE INDEX uk_doc_folder_system
    ON public.agent_document_folder (tenant_id, owner_user_id, system_key)
    WHERE delete_flag = false AND system_key IS NOT NULL;

-- Manual folders are unique inside one tenant/owner/parent.
DROP INDEX IF EXISTS public.uk_doc_folder_manual_name;
CREATE UNIQUE INDEX uk_doc_folder_manual_name
    ON public.agent_document_folder (tenant_id, owner_user_id, COALESCE(parent_id, 0), name)
    WHERE delete_flag = false AND instance_id IS NULL AND system_key IS NULL;

-- 3) Create the missing per-tenant system root for owners whose folders were nested under
--    another tenant's root.
INSERT INTO public.agent_document_folder
    (tenant_id, owner_user_id, name, system_key, created_by, updated_by)
SELECT DISTINCT f.tenant_id, f.owner_user_id, '分身文档', 'INSTANCE_ROOT',
       COALESCE(f.created_by, 'system'), COALESCE(f.updated_by, 'system')
FROM public.agent_document_folder f
WHERE f.delete_flag = false
  AND f.tenant_id > 0
  AND NOT EXISTS (
      SELECT 1 FROM public.agent_document_folder r
      WHERE r.delete_flag = false
        AND r.tenant_id = f.tenant_id
        AND r.owner_user_id = f.owner_user_id
        AND r.system_key = 'INSTANCE_ROOT'
  )
ON CONFLICT DO NOTHING;

-- 4) Re-parent instance folders that were attached to a root in another tenant.
UPDATE public.agent_document_folder c
SET parent_id = r.id,
    updated_at = now()
FROM public.agent_document_folder p,
     public.agent_document_folder r
WHERE c.delete_flag = false
  AND c.parent_id = p.id
  AND p.tenant_id <> c.tenant_id
  AND r.delete_flag = false
  AND r.tenant_id = c.tenant_id
  AND r.owner_user_id = c.owner_user_id
  AND r.system_key = 'INSTANCE_ROOT';
