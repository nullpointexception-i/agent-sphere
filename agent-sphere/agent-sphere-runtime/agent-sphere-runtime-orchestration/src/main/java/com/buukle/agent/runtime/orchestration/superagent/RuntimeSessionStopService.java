package com.buukle.agent.runtime.orchestration.superagent;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.SessionSurface;
import com.buukle.agent.common.context.SessionSurfaceHolder;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.superagent.spi.SessionStopPort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * System-context implementation of {@link SessionStopPort}.
 *
 * <p>IM conversation stops may be triggered by any conversation member, while Router/Group-Router
 * sessions are owned by the avatar owner and treated as internal sessions. Elevate only for the
 * duration of the stop call so {@link ChatRuntimeService#stopSession(Long)} can authorize it
 * without relaxing normal console access checks.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RuntimeSessionStopService implements SessionStopPort {

    private final SessionSpi sessionSpi;
    private final ChatRuntimeService chatRuntimeService;
    private final UserSpi userSpi;

    @Override
    public void stopSession(Long sessionId) {
        if (sessionId == null) {
            return;
        }
        SessionVO session = sessionSpi.getSessionShared(sessionId);
        if (session == null) {
            return;
        }
        TenantUtil.stop();
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        SessionSurface previousSurface = SessionSurfaceHolder.current();
        SessionSurfaceHolder.set(SessionSurface.INTERNAL);
        try {
            AuthContext.setSuperAdmin(true);
            if (session.getCreatedBy() != null) {
                AuthContext.setUsername(session.getCreatedBy());
                restoreOwnerUserId(session.getCreatedBy());
            }
            if (session.getTenantId() != null) {
                TenantContext.set(session.getTenantId());
                TenantScopeHolder.start(TenantScope.tenantOnly(
                        session.getTenantId(), session.getCreatedBy()));
            }
            chatRuntimeService.stopSession(sessionId);
        } finally {
            if (previousSurface == null) {
                SessionSurfaceHolder.clear();
            } else {
                SessionSurfaceHolder.set(previousSurface);
            }
            TenantUtil.stop();
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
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
            log.warn("Failed to resolve session-stop owner userId: username={}, error={}",
                    username, e.getMessage());
        }
    }
}
