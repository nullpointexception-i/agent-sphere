-- V214: suppress notifications stranded by the legacy background-job event codec mismatch.
-- They are historical rows that cannot be replayed safely (replaying would start one Run per notification).

UPDATE agent_session_notification
SET status = 'SUPPRESSED',
    remark = 'Suppressed stale background-job notification from the legacy event codec mismatch'
WHERE status = 'PENDING';
