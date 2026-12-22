package com.buukle.agent.superagent.service;

import com.buukle.agent.superagent.dtvo.dto.ResolveApprovalDTO;
import com.buukle.agent.superagent.dtvo.vo.PendingApprovalVO;

import java.util.List;

public interface SuperAgentApprovalService {

    /** Pending L2 approvals owned by the current user (all for super admins). */
    default List<PendingApprovalVO> listPending() {
        return listPending(null, null, null);
    }

    /** Pending L2 approvals, optionally narrowed to one session, avatar, or work item. */
    List<PendingApprovalVO> listPending(Long sessionId, Long superAgentId, Long workItemId);

    /** Resolve one approval as the current user; idempotent when already closed. */
    void resolve(String approvalId, ResolveApprovalDTO dto);
}
