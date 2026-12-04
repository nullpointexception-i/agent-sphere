-- Approval tool calls are typed DTO lists now, not JSON strings.
-- Rename the columns so the persisted shape matches the domain contract.

ALTER TABLE agent_tool_approval RENAME COLUMN tool_calls_json TO tool_calls;
ALTER TABLE agent_session_input RENAME COLUMN tool_calls_json TO tool_calls;

-- The legacy clarification tool-approval path is gone; drop its unused column.
ALTER TABLE agent_pending_clarification DROP COLUMN IF EXISTS tool_calls_json;

-- IM router cards stored the batch under the old string key. Move it to the
-- typed list key and leave malformed/empty values as an empty batch.
UPDATE im_message
SET content = jsonb_set(
        content - 'toolCallsJson',
        '{toolCalls}',
        CASE
            WHEN coalesce(content ->> 'toolCallsJson', '') ~ '^\s*\[' THEN
                (content ->> 'toolCallsJson')::jsonb
            ELSE '[]'::jsonb
        END
    )
WHERE content ? 'toolCallsJson';
