-- V215: server-side desktop embedded browser history and bookmarks (device domain)

CREATE TABLE IF NOT EXISTS agent_device_browser_history (
    id                BIGSERIAL PRIMARY KEY,
    tenant_id         BIGINT       NOT NULL DEFAULT 0,
    owner_user_id     BIGINT       NOT NULL,
    device_id         BIGINT       NOT NULL,
    connection_id     BIGINT,
    client_entry_id   VARCHAR(64)  NOT NULL,
    url               TEXT         NOT NULL,
    url_hash          VARCHAR(64)  NOT NULL,
    title             VARCHAR(500),
    favicon_url       TEXT,
    visited_at        TIMESTAMP    NOT NULL,
    source            VARCHAR(32)  NOT NULL DEFAULT 'DESKTOP_EMBEDDED',
    status            VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    remark            VARCHAR(512),
    delete_flag       BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by        VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by        VARCHAR(64)  NOT NULL DEFAULT '',
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_device_browser_history_client
    ON agent_device_browser_history (owner_user_id, client_entry_id)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_device_browser_history_user_time
    ON agent_device_browser_history (owner_user_id, visited_at DESC)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_device_browser_history_user_device
    ON agent_device_browser_history (owner_user_id, device_id, visited_at DESC)
    WHERE delete_flag = FALSE;

CREATE TABLE IF NOT EXISTS agent_device_browser_bookmark (
    id                  BIGSERIAL PRIMARY KEY,
    tenant_id           BIGINT       NOT NULL DEFAULT 0,
    owner_user_id       BIGINT       NOT NULL,
    device_id           BIGINT,
    connection_id       BIGINT,
    client_bookmark_id  VARCHAR(64)  NOT NULL,
    url                 TEXT         NOT NULL,
    url_hash            VARCHAR(64)  NOT NULL,
    title               VARCHAR(500),
    favicon_url         TEXT,
    folder              VARCHAR(128),
    sort_order          INTEGER      NOT NULL DEFAULT 0,
    status              VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    remark              VARCHAR(512),
    delete_flag         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by          VARCHAR(64)  NOT NULL DEFAULT '',
    updated_by          VARCHAR(64)  NOT NULL DEFAULT '',
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_device_browser_bookmark_client
    ON agent_device_browser_bookmark (owner_user_id, client_bookmark_id)
    WHERE delete_flag = FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS uk_device_browser_bookmark_user_url
    ON agent_device_browser_bookmark (owner_user_id, url_hash)
    WHERE delete_flag = FALSE;
CREATE INDEX IF NOT EXISTS idx_device_browser_bookmark_user
    ON agent_device_browser_bookmark (owner_user_id, folder, sort_order)
    WHERE delete_flag = FALSE;
