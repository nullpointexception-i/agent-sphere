package com.buukle.agent.instance.spi;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ApprovalToolCallDTO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;

import java.util.List;

public interface ToolApprovalSpi {
    void createPending(String approvalId, Long sessionId, Long runId,
                       List<ApprovalToolCallDTO> toolCalls);

    ToolApprovalVO getPending(Long sessionId);

    ToolApprovalVO getByApprovalId(String approvalId);

    List<ToolApprovalVO> listPendingByRunId(Long runId);

    ToolApprovalVO findResumableByRunId(Long runId);

    boolean resolve(String approvalId, List<ApprovalDecisionDTO> decisions, String status, String approvedBy);

    void consume(String approvalId);

    void dismissByRunId(Long runId, String status);

    /** Desktop-local approval persisted in the same table with source=DESKTOP. */
    ToolApprovalVO createDesktopPending(String approvalId, Long sessionId, Long runId,
                                        Long connectionId, List<ApprovalToolCallDTO> toolCalls,
                                        String scope, java.time.LocalDateTime expiresAt);

    ToolApprovalVO resolveDesktop(String approvalId, Long connectionId,
                                  List<ApprovalDecisionDTO> decisions,
                                  String status, String approvedBy);

    ToolApprovalVO getDesktopApproval(String approvalId);

    java.util.List<ToolApprovalVO> listApprovals(Long sessionId, Long runId, String status,
                                                  String source);
}
