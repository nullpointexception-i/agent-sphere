-- Device / connection model: local runtimes become device connections.
-- A device is the stable machine identity; a connection is one runtime instance on it.

CREATE TABLE IF NOT EXISTS agent_device (
    id BIGSERIAL PRIMARY KEY,
    tenant_id BIGINT,
    owner_user_id BIGINT,
    device_key VARCHAR(128),
    name VARCHAR(255),
    os VARCHAR(64),
    arch VARCHAR(64),
    status VARCHAR(32),
    last_seen_at TIMESTAMP,
    remark VARCHAR(512),
    delete_flag BOOLEAN DEFAULT FALSE,
    created_by VARCHAR(64),
    updated_by VARCHAR(64),
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);

ALTER TABLE agent_local_runtime RENAME TO agent_device_connection;
ALTER TABLE agent_device_connection RENAME COLUMN runtime_kind TO connection_kind;
ALTER TABLE agent_device_connection ADD COLUMN IF NOT EXISTS device_id BIGINT;

-- The agent now points at a device connection, not a local runtime.
ALTER TABLE agent_super_agent RENAME COLUMN local_runtime_id TO device_connection_id;

-- One device per (tenant, owner, device_key); runtimes without a key get one device each.
INSERT INTO agent_device (tenant_id, owner_user_id, device_key, name, os, arch, status,
                          last_seen_at, created_by, updated_by, created_at, updated_at)
SELECT DISTINCT ON (tenant_id, owner_user_id, device_key)
       tenant_id, owner_user_id, device_key, name, os, arch, status,
       last_seen_at, created_by, updated_by, created_at, updated_at
FROM agent_device_connection
WHERE device_key IS NOT NULL AND delete_flag = false
ORDER BY tenant_id, owner_user_id, device_key, id;

INSERT INTO agent_device (tenant_id, owner_user_id, device_key, name, os, arch, status,
                          last_seen_at, created_by, updated_by, created_at, updated_at)
SELECT tenant_id, owner_user_id, 'connection:' || id, name, os, arch, status,
       last_seen_at, created_by, updated_by, created_at, updated_at
FROM agent_device_connection
WHERE device_key IS NULL AND delete_flag = false;

UPDATE agent_device_connection c
SET device_id = d.id
FROM agent_device d
WHERE d.tenant_id = c.tenant_id
  AND d.owner_user_id = c.owner_user_id
  AND (
      (c.device_key IS NOT NULL AND d.device_key = c.device_key)
      OR (c.device_key IS NULL AND d.device_key = 'connection:' || c.id)
  );

-- Sessions point at a device connection, not a desktop-local runtime.
ALTER TABLE agent_session RENAME COLUMN desktop_device_id TO device_connection_id;
ALTER INDEX IF EXISTS idx_session_desktop_device RENAME TO idx_session_device_connection;

-- Tasks
ALTER TABLE agent_local_task RENAME TO agent_device_task;
ALTER TABLE agent_device_task RENAME COLUMN runtime_id TO connection_id;
ALTER TABLE agent_device_task ADD COLUMN IF NOT EXISTS device_id BIGINT;
ALTER TABLE agent_device_task ADD COLUMN IF NOT EXISTS session_id BIGINT;
UPDATE agent_device_task t
SET device_id = c.device_id
FROM agent_device_connection c
WHERE c.id = t.connection_id AND t.device_id IS NULL;
UPDATE agent_device_task t
SET session_id = a.id
FROM agent_session a
WHERE a.super_agent_id = t.super_agent_id
  AND a.thread_id = t.thread_id
  AND a.delete_flag = 0
  AND t.session_id IS NULL;

-- Sessions
ALTER TABLE agent_local_session RENAME TO agent_device_session;
ALTER TABLE agent_device_session RENAME COLUMN runtime_id TO connection_id;
ALTER TABLE agent_device_session ADD COLUMN IF NOT EXISTS device_id BIGINT;
ALTER TABLE agent_device_session ADD COLUMN IF NOT EXISTS session_id BIGINT;
UPDATE agent_device_session s
SET device_id = c.device_id
FROM agent_device_connection c
WHERE c.id = s.connection_id AND s.device_id IS NULL;
UPDATE agent_device_session s
SET session_id = a.id
FROM agent_session a
WHERE a.super_agent_id = s.super_agent_id
  AND a.thread_id = s.thread_id
  AND a.delete_flag = 0
  AND s.session_id IS NULL;

-- Approvals are owned by a device connection.
ALTER TABLE agent_tool_approval RENAME COLUMN device_id TO connection_id;

-- Tools
ALTER TABLE agent_local_tool RENAME TO agent_device_tool;
ALTER TABLE agent_device_tool RENAME COLUMN runtime_id TO connection_id;
ALTER TABLE agent_device_tool ADD COLUMN IF NOT EXISTS device_id BIGINT;
UPDATE agent_device_tool t
SET device_id = c.device_id
FROM agent_device_connection c
WHERE c.id = t.connection_id AND t.device_id IS NULL;

-- Tool runs
ALTER TABLE agent_local_tool_run RENAME TO agent_device_tool_run;
ALTER TABLE agent_device_tool_run RENAME COLUMN runtime_id TO connection_id;
ALTER TABLE agent_device_tool_run ADD COLUMN IF NOT EXISTS device_id BIGINT;
UPDATE agent_device_tool_run r
SET device_id = c.device_id
FROM agent_device_connection c
WHERE c.id = r.connection_id AND r.device_id IS NULL;

-- Delivery links
ALTER TABLE agent_local_task_delivery RENAME TO agent_device_task_delivery;

-- Indexes
-- Keep one session mapping per (device, connection, session) before adding the unique index.
DELETE FROM agent_device_session a
USING agent_device_session b
WHERE a.id < b.id
  AND a.device_id = b.device_id
  AND a.connection_id = b.connection_id
  AND a.session_id = b.session_id
  AND a.session_id IS NOT NULL
  AND a.delete_flag = false
  AND b.delete_flag = false;

CREATE INDEX IF NOT EXISTS idx_device_connection_owner
    ON agent_device_connection(owner_user_id, status, last_seen_at);
-- A device may hold one connection per kind (for example OPENCODE and CODEX).
DROP INDEX IF EXISTS uk_local_runtime_device;
DROP INDEX IF EXISTS uk_local_runtime_device_owner;
CREATE UNIQUE INDEX IF NOT EXISTS uk_device_connection_owner_key_kind
    ON agent_device_connection(owner_user_id, device_key, connection_kind)
    WHERE delete_flag = false AND device_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uk_device_owner_key
    ON agent_device(tenant_id, owner_user_id, device_key)
    WHERE delete_flag = false AND device_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_device_task_device_status
    ON agent_device_task(device_id, status);
CREATE INDEX IF NOT EXISTS idx_device_task_connection_status
    ON agent_device_task(connection_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS uk_device_session_device_connection_session
    ON agent_device_session(device_id, connection_id, session_id)
    WHERE delete_flag = false AND session_id IS NOT NULL;
