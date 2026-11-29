-- V199: bind chat scenes to application-owned instances in the application layer.
-- The scene config no longer carries agentInstanceId.

CREATE TABLE IF NOT EXISTS biz_application_instance (
    id               BIGSERIAL PRIMARY KEY,
    tenant_id        BIGINT       NOT NULL,
    application_id   BIGINT       NOT NULL,
    scene_id         BIGINT       NOT NULL,
    owner_scope      VARCHAR(16)  NOT NULL,
    owner_user_id    BIGINT,
    instance_id      BIGINT       NOT NULL,
    status           VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
    remark           VARCHAR(255),
    delete_flag      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by       VARCHAR(64),
    updated_by       VARCHAR(64),
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_biz_application_instance
    ON biz_application_instance (
        tenant_id, application_id, scene_id, owner_scope,
        COALESCE(owner_user_id, 0)
    )
    WHERE delete_flag = FALSE;

CREATE INDEX IF NOT EXISTS idx_biz_application_instance_instance
    ON biz_application_instance (tenant_id, instance_id)
    WHERE delete_flag = FALSE;

-- Keep a one-time copy so a code rollback can restore the previous scene config.
CREATE TABLE IF NOT EXISTS biz_application_scene_config_backup (
    scene_id     BIGINT PRIMARY KEY,
    config       TEXT,
    backed_up_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO biz_application_scene_config_backup (scene_id, config)
SELECT id, config::text
FROM biz_application_scene
WHERE config IS NOT NULL
  AND config::text LIKE '{%'
  AND (config #> '{chat,agentInstanceId}') IS NOT NULL
ON CONFLICT (scene_id) DO NOTHING;

UPDATE biz_application_scene
SET config = config #- '{chat,agentInstanceId}'
WHERE config IS NOT NULL
  AND config::text LIKE '{%'
  AND (config #> '{chat,agentInstanceId}') IS NOT NULL;
