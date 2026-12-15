-- Automation log payload: trigger input snapshot and final assistant reply.

ALTER TABLE agent_task_automation_log
    ADD COLUMN IF NOT EXISTS input_json TEXT;
ALTER TABLE agent_task_automation_log
    ADD COLUMN IF NOT EXISTS result_text TEXT;

-- Existing logs: reuse the user message and assistant reply already persisted on the linked run.
UPDATE agent_task_automation_log l
SET input_json = json_build_object(
        'message', r.user_message,
        'noClarification', TRUE,
        'deviceConnectionId', NULL
    )::text,
    result_text = r.assistant_reply,
    error_message = CASE
        WHEN l.status = 'FAILED' AND r.error_message IS NOT NULL AND r.error_message <> ''
            THEN LEFT(r.error_message, 500)
        ELSE l.error_message
    END
FROM agent_run r
WHERE l.run_id = r.id
  AND l.input_json IS NULL;

-- Logs that never created a run fall back to the configured automation prompt snapshot.
UPDATE agent_task_automation_log l
SET input_json = json_build_object(
        'message', a.prompt,
        'noClarification', TRUE,
        'deviceConnectionId', NULL
    )::text
FROM agent_task_automation a
WHERE l.automation_id = a.id
  AND l.input_json IS NULL;
