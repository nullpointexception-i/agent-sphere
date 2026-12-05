-- Separate device presence, connection presence and driver status.
-- A device is the machine; a connection is one runtime kind on that machine.

ALTER TABLE agent_device
    ADD COLUMN IF NOT EXISTS token_hash VARCHAR(128);
ALTER TABLE agent_device
    ADD COLUMN IF NOT EXISTS token_prefix VARCHAR(16);

CREATE UNIQUE INDEX IF NOT EXISTS uk_device_token
    ON agent_device(token_hash)
    WHERE delete_flag = false AND token_hash IS NOT NULL;

ALTER TABLE agent_device_connection
    ADD COLUMN IF NOT EXISTS driver_state VARCHAR(32);
ALTER TABLE agent_device_connection
    ADD COLUMN IF NOT EXISTS driver_version VARCHAR(64);
ALTER TABLE agent_device_connection
    ADD COLUMN IF NOT EXISTS driver_message VARCHAR(512);
