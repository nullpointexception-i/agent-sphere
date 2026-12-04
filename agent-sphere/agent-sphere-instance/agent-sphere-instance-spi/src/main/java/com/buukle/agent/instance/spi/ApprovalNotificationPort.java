package com.buukle.agent.instance.spi;

/**
 * Optional port: push a notification to the device that owns a desktop approval.
 *
 * <p>The desktop keeps a long-lived SSE connection; a decision made from the web console
 * should reach it immediately instead of waiting for the next status poll.
 */
public interface ApprovalNotificationPort {

    /**
     * Notify the owning device that an approval reached a final status.
     *
     * @param approvalId approval identifier
     * @param connectionId   device connection id that owns the approval
     * @param status     final status (APPROVED / DENIED / CANCELLED / EXPIRED)
     */
    void notifyDecided(String approvalId, Long connectionId, String status);
}
