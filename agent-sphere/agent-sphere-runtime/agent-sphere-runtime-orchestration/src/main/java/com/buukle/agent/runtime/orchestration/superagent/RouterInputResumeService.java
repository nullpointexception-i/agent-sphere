package com.buukle.agent.runtime.orchestration.superagent;

import com.buukle.agent.common.context.TenantScopeHolder;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.context.AgentContextSnapshot;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.SessionSurface;
import com.buukle.agent.common.context.SessionSurfaceHolder;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.superagent.spi.RouterInputResumePort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Resumes a parked Router run from the IM channel by acting as the session owner.
 *
 * <p>Mirrors {@link AgentRouterRunService}: background threads run without tenant/auth
 * context, then the Router session owner is applied so
 * {@code ChatRuntimeService#assertSessionOwnership} passes.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RouterInputResumeService implements RouterInputResumePort {

    private final SessionSpi sessionSpi;
    private final ChatRuntimeService chatRuntimeService;
    private final UserSpi userSpi;

    @Override
    public void answerClarification(Long sessionId, Long runId, String clarificationId, String response) {
        withOwnerContext(sessionId, () ->
                chatRuntimeService.resumeFromClarification(sessionId, runId, response, clarificationId));
    }

    @Override
    public void resolveApproval(Long sessionId, Long runId, String approvalId,
                                List<ApprovalDecisionDTO> decisions) {
        resolveApproval(sessionId, runId, approvalId, decisions, null);
    }

    @Override
    public void resolveApproval(Long sessionId, Long runId, String approvalId,
                                List<ApprovalDecisionDTO> decisions, String approvedBy) {
        withOwnerContext(sessionId, () -> chatRuntimeService.resolveToolApproval(
                sessionId, runId, approvalId, decisions, approvedBy));
    }

    private void withOwnerContext(Long sessionId, Runnable action) {
        AgentContextSnapshot caller = AgentContextSnapshot.capture();
        TenantUtil.stop();
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        try {
            SessionVO session = sessionSpi.getSession(sessionId);
            if (session == null) {
                return;
            }
            // ROUTER sessions are internal: the resume must look like a runtime call, not a
            // console request, otherwise SessionAccessPolicy rejects it as read-only.
            SessionSurfaceHolder.set(SessionSurface.INTERNAL);
            AuthContext.setSuperAdmin(true);
            String createdBy = session.getCreatedBy();
            if (createdBy != null) {
                AuthContext.setUsername(createdBy);
                restoreOwnerUserId(createdBy);
            }
            action.run();
        } finally {
            caller.restore();
        }
    }

    private void restoreOwnerUserId(String username) {
        if (userSpi == null) {
            return;
        }
        try {
            Long userId = userSpi.findUserIdByUsername(username);
            if (userId != null) {
                AuthContext.setUserId(userId);
            }
        } catch (RuntimeException e) {
            log.warn("Failed to resolve router resume owner userId: username={}, error={}",
                    username, e.getMessage());
        }
    }
}
