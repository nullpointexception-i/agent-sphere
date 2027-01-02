-- HMAC signing settings for an external application.
CREATE TABLE biz_application_service_signing (
    application_id bigint NOT NULL REFERENCES biz_application(id),
    service_name varchar(64) NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'DISABLED',
    hmac_ciphertext text,
    revision bigint NOT NULL DEFAULT 1,
    remark varchar(512),
    delete_flag boolean NOT NULL DEFAULT false,
    created_by varchar(64) NOT NULL,
    updated_by varchar(64) NOT NULL,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now(),
    PRIMARY KEY (service_name),
    CHECK (status IN ('ACTIVE', 'DISABLED'))
);

CREATE UNIQUE INDEX uq_application_service_signing_application
    ON biz_application_service_signing (application_id) WHERE NOT delete_flag;
