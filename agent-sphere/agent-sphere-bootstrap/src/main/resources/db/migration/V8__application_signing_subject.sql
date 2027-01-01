-- Keep generated application bindings scoped to a signing service.
ALTER TABLE agent_sso_identity ADD COLUMN managed_service_name varchar(64);
