-- V224: resource-level non-retention toggle for the open completions API.
-- TRUE (default) keeps the existing call-record / interaction-record behavior for every
-- current consumer (chat, Bole resources, existing rows). FALSE marks an approved
-- non-retaining resource: calls skip call-record persistence, LLM interaction-event
-- publishing (success and failure) and request/response body logging.

ALTER TABLE agent_completions
    ADD COLUMN IF NOT EXISTS retention_enabled BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN agent_completions.retention_enabled IS
    'When FALSE, calls to this resource must not persist input/output (call record, LLM interaction record, body logs); approved non-retaining integrations only. Default TRUE keeps legacy retention.';