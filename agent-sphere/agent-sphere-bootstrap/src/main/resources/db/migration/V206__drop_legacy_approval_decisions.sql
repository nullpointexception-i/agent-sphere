-- Remove the legacy JSON-named approval payload columns.

ALTER TABLE agent_tool_approval DROP COLUMN IF EXISTS decisions_json;
ALTER TABLE agent_session_input DROP COLUMN IF EXISTS decisions_json;
