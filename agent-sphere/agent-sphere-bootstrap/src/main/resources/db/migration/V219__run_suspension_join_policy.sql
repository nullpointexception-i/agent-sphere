-- V219: multi-condition suspension join policy (ANY = first READY wins, ALL = wait for every condition).

ALTER TABLE agent_run_suspension
    ADD COLUMN IF NOT EXISTS join_policy VARCHAR(8) NOT NULL DEFAULT 'ANY';
