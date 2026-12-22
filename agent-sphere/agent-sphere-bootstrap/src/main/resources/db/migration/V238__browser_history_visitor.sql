-- Record whether a browser history entry was visited by a user or by an AI agent tab.

ALTER TABLE agent_device_browser_history
    ADD COLUMN IF NOT EXISTS visited_by VARCHAR(16) NOT NULL DEFAULT 'USER';
