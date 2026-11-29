-- External (qiankun) application entry metadata.

ALTER TABLE biz_application
    ADD COLUMN IF NOT EXISTS entry_url VARCHAR(1024);

ALTER TABLE biz_application
    ADD COLUMN IF NOT EXISTS active_rule VARCHAR(256);

ALTER TABLE biz_application
    ADD COLUMN IF NOT EXISTS app_version VARCHAR(64);

ALTER TABLE biz_application
    ADD COLUMN IF NOT EXISTS compatible_as VARCHAR(128);

ALTER TABLE biz_application
    ADD COLUMN IF NOT EXISTS allowed_origins TEXT;

ALTER TABLE biz_application
    ADD COLUMN IF NOT EXISTS health_url VARCHAR(1024);
