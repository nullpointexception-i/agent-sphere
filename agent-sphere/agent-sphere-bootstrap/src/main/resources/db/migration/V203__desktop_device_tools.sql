-- Decouple local tools from per-device tool ids.
-- Logical local tools bind by capability_key; device resolution happens at run time.

ALTER TABLE agent_instance_capability
    ADD COLUMN IF NOT EXISTS capability_key VARCHAR(64) NOT NULL DEFAULT '';

DROP INDEX IF EXISTS uk_instcap_bind;
CREATE UNIQUE INDEX IF NOT EXISTS uk_instcap_bind
    ON agent_instance_capability (instance_id, capability_type, capability_id, capability_key)
    WHERE delete_flag = 0;

ALTER TABLE agent_session
    ADD COLUMN IF NOT EXISTS desktop_device_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_session_desktop_device
    ON agent_session (desktop_device_id)
    WHERE desktop_device_id IS NOT NULL;
