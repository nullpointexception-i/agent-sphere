-- Structured approval decisions and clarification answers.

ALTER TABLE agent_tool_approval
    ADD COLUMN IF NOT EXISTS decisions TEXT;

UPDATE agent_tool_approval
SET decisions = decisions_json
WHERE decisions IS NULL AND decisions_json IS NOT NULL;

ALTER TABLE agent_session_input
    ADD COLUMN IF NOT EXISTS decisions TEXT,
    ADD COLUMN IF NOT EXISTS answer TEXT;

UPDATE agent_session_input
SET decisions = decisions_json
WHERE input_type = 'APPROVAL' AND decisions IS NULL;

UPDATE agent_session_input
SET answer = decisions_json
WHERE input_type = 'CLARIFICATION' AND answer IS NULL;

-- IM cards were persisted with the old decisionsJson key.
UPDATE im_message
SET content = jsonb_set(
        content - 'decisionsJson',
        '{decisions}',
        (content ->> 'decisionsJson')::jsonb
    )
WHERE content ->> 'cardType' = 'ROUTER_APPROVAL'
  AND content ? 'decisionsJson';

UPDATE im_message
SET content = jsonb_set(
        content - 'decisionsJson',
        '{answer}',
        (content ->> 'decisionsJson')::jsonb
    )
WHERE content ->> 'cardType' = 'ROUTER_CLARIFICATION'
  AND content ? 'decisionsJson';
