package com.buukle.agent.common.notification;

/**
 * Signals that a tool approval changed state, so the owning user's open clients can refresh.
 *
 * <p>Implementations must be best-effort: a delivery failure must never fail the approval
 * transaction. Clients refetch the authoritative approval list after receiving the signal.
 */
public interface ApprovalChangedPort {

    void publishApprovalChanged(Long userId, String approvalId, String status, String source,
                                Long sessionId, String sessionType, Long threadId);
}
