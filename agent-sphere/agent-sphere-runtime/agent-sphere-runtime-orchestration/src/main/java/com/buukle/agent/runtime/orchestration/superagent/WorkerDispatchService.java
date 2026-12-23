package com.buukle.agent.runtime.orchestration.superagent;

import com.buukle.agent.common.context.AgentContextSnapshot;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.SessionSurface;
import com.buukle.agent.common.context.SessionSurfaceHolder;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.dto.SendMessageDTO;
import com.buukle.agent.instance.dtvo.enums.SessionType;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.dtvo.vo.UserVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.orchestration.dtvo.vo.ChatMessageResponseVO;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import com.buukle.agent.superagent.spi.DispatchResult;
import com.buukle.agent.superagent.spi.WorkerBindingPort;
import com.buukle.agent.superagent.spi.WorkerDispatchCommand;
import com.buukle.agent.superagent.spi.WorkerDispatchPort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

/**
 * Worker dispatch: create a dedicated Worker Session for a Work Item and start one run.
 *
 * <p>superagent-service depends only on {@link WorkerDispatchPort}; this class, inside orchestration,
 * reuses {@link ChatRuntimeService}'s session/run capabilities. A Worker session is a system-internal session
 * ({@code sessionType=WORKER}) owned by the avatar's owner; the task context is established before any
 * resource lookup so owner-scoped instance checks and Worker tools see a complete identity.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WorkerDispatchService implements WorkerDispatchPort {

    private static final int MAX_TITLE = 200;
    private static final int MAX_MESSAGE = 5000;

    private final InstanceSpi instanceSpi;
    private final SessionSpi sessionSpi;
    private final UserSpi userSpi;
    private final ChatRuntimeService chatRuntimeService;
    private final ObjectProvider<WorkerBindingPort> bindingPortProvider;

    @Override
    public DispatchResult dispatch(WorkerDispatchCommand command) {
        if (command == null || command.workItemId() == null) {
            return DispatchResult.rejected("workItemId is required");
        }
        if (command.workerInstanceId() == null) {
            return DispatchResult.rejected("workerInstanceId is required");
        }
        if (command.goal() == null || command.goal().isBlank()) {
            return DispatchResult.rejected("goal is required");
        }
        if (command.tenantId() == null) {
            return DispatchResult.rejected("tenantId is required");
        }

        String callerToken = AuthContext.getToken();
        AgentContextSnapshot caller = AgentContextSnapshot.capture();
        TenantUtil.stop();
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        SessionSurfaceHolder.clear();
        try {
            TenantContext.set(command.tenantId());
            String ownerUsername = resolveOwnerUsername(command);
            if (ownerUsername == null) {
                return DispatchResult.rejected("worker owner username is missing");
            }
            TenantScopeHolder.start(TenantScope.tenantOnly(command.tenantId(), ownerUsername));
            TenantUtil.start(ownerUsername);
            AuthContext.setSuperAdmin(true);
            Long ownerUserId = command.ownerUserId();
            if (ownerUserId == null) {
                try {
                    ownerUserId = userSpi.findUserIdByUsername(ownerUsername);
                } catch (RuntimeException e) {
                    log.debug("Worker owner userId lookup failed: username={}", ownerUsername);
                }
            }
            if (ownerUserId != null) {
                AuthContext.setUserId(ownerUserId);
            }
            AuthContext.setUsername(ownerUsername);
            SessionSurfaceHolder.set(SessionSurface.INTERNAL);

            if (instanceSpi.getInstance(command.workerInstanceId()) == null) {
                return DispatchResult.rejected("worker instance not found: " + command.workerInstanceId());
            }

            CreateSessionDTO sessionDTO = new CreateSessionDTO();
            sessionDTO.setAgentInstanceId(command.workerInstanceId());
            sessionDTO.setTitle(workerTitle(command));
            sessionDTO.setSessionType(SessionType.WORKER);
            sessionDTO.setSuperAgentId(command.superAgentId());
            sessionDTO.setThreadId(command.threadId());
            sessionDTO.setCreatedBy(ownerUsername);
            SessionVO session = sessionSpi.createSession(sessionDTO);

            WorkerBindingPort binding = bindingPortProvider.getIfAvailable();
            if (binding != null) {
                binding.bind(command.workItemId(), session.getId());
            }
            sessionSpi.bindWorkItem(session.getId(), command.workItemId());

            SendMessageDTO message = new SendMessageDTO();
            message.setMessage(truncate(command.goal(), MAX_MESSAGE));
            message.setRunMode(command.runMode() == null ? "WRITE" : command.runMode());
            message.setNoClarification(true);
            ChatMessageResponseVO response = chatRuntimeService.chat(session.getId(), message);
            return DispatchResult.ok(session.getId(), response == null ? null : response.getRunId());
        } catch (Exception e) {
            log.warn("Worker run start failed: workItem={}, error={}", command.workItemId(), e.getMessage());
            return DispatchResult.rejected(e.getMessage());
        } finally {
            caller.restore();
            if (callerToken != null) {
                AuthContext.setToken(callerToken);
            }
        }
    }

    private String resolveOwnerUsername(WorkerDispatchCommand command) {
        if (command.ownerUsername() != null && !command.ownerUsername().isBlank()) {
            return command.ownerUsername().trim();
        }
        if (command.ownerUserId() == null) {
            return null;
        }
        try {
            UserIdentityVO identity = userSpi.identity(command.ownerUserId());
            if (identity != null && identity.getUsername() != null && !identity.getUsername().isBlank()) {
                return identity.getUsername().trim();
            }
        } catch (Exception e) {
            log.debug("Worker owner identity lookup failed: userId={}", command.ownerUserId());
        }
        try {
            UserVO owner = userSpi.getByUserId(command.ownerUserId());
            if (owner != null && owner.getUsername() != null && !owner.getUsername().isBlank()) {
                return owner.getUsername().trim();
            }
        } catch (Exception e) {
            log.debug("Worker owner lookup failed: userId={}", command.ownerUserId());
        }
        return null;
    }

    private static String workerTitle(WorkerDispatchCommand command) {
        String goal = command.goal() == null ? "" : command.goal().replace('\n', ' ').trim();
        String title = "Worker: " + (goal.isBlank() ? "#" + command.workItemId() : goal);
        return truncate(title, MAX_TITLE);
    }

    private static String truncate(String text, int max) {
        if (text == null) {
            return null;
        }
        return text.length() <= max ? text : text.substring(0, max);
    }
}
