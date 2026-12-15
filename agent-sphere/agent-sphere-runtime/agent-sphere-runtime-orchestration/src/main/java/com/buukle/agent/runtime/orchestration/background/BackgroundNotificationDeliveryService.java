package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.constant.RunMode;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobNotificationPayload;
import com.buukle.agent.instance.dtvo.dto.CreateRunDTO;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.enums.RunType;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.runtime.kernel.constants.RuntimeEventTypeConstant;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import com.buukle.agent.util.TextSanitizer;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.util.List;

/** Delivers a durable background-result notification into a session (queue while active, new run while idle). */
@Slf4j
@Service
@RequiredArgsConstructor
public class BackgroundNotificationDeliveryService {

    private final RunSpi runSpi;
    private final SessionSpi sessionSpi;
    private final SessionInputManager inputManager;
    private final RuntimeOrchestrator orchestrator;
    private final ApplicationEventPublisher eventPublisher;

    public void deliver(SessionNotificationVO notification) {
        if (notification == null || notification.getSessionId() == null || notification.getPayloadJson() == null) {
            return;
        }
        BackgroundJobNotificationPayload payload;
        try {
            payload = JsonUtils.getMapper().readValue(
                    notification.getPayloadJson(), BackgroundJobNotificationPayload.class);
        } catch (Exception e) {
            log.warn("Background notification payload parse failed: notificationId={} error={}",
                    notification.getNotificationId(), e.getMessage());
            return;
        }
        String message = TextSanitizer.sanitize(renderMessage(payload));
        Long sessionId = notification.getSessionId();
        RunVO active = runSpi.findActiveRun(sessionId);
        if (active != null) {
            inputManager.queue(sessionId, message, null, false, List.of(), null);
            // An active run picks queued input at its next boundary; the coordinator also restarts
            // the run while unwinding if input is still pending. Never start a second run context here.
            return;
        }
        submitNewRun(notification, payload, message, sessionId);
    }

    private void submitNewRun(SessionNotificationVO notification, BackgroundJobNotificationPayload payload,
                              String message, Long sessionId) {
        // Background listener threads have no request context; rebuild the session tenant explicitly.
        PendingWaitWakeContext.clear();
        try {
            SessionVO session = sessionSpi.getSession(sessionId);
            if (session == null) {
                log.warn("Background notification session missing: sessionId={}", sessionId);
                return;
            }
            String createdBy = session.getCreatedBy();
            TenantContext.set(session.getTenantId());
            if (session.getTenantId() != null) {
                TenantScopeHolder.start(TenantScope.tenantOnly(session.getTenantId(), createdBy));
            }
            if (createdBy != null && !createdBy.isBlank()) {
                AuthContext.setUsername(createdBy);
            }
            CreateRunDTO dto = new CreateRunDTO();
            dto.setSessionId(sessionId);
            dto.setUserMessage(message);
            dto.setType(RunType.AUTO);
            dto.setRunMode(RunMode.from(session.getRunMode()).name());
            RunVO run = runSpi.createRun(dto);
            eventPublisher.publishEvent(new RuntimeEventVO(
                    RunStatus.PENDING,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(run.getId())
                            .jobId(payload.getJobId())
                            .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + run.getId())
                            .build()));
            orchestrator.asyncHandleUserMessage(run, sessionId, message, null, false, List.of());
            log.info("Background notification started new run: notificationId={} sessionId={} runId={} jobId={}",
                    notification.getNotificationId(), sessionId, run.getId(), payload.getJobId());
        } catch (Exception e) {
            log.warn("Background notification could not start a run: sessionId={} error={}",
                    sessionId, e.getMessage());
            throw e;
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }

    private static String renderMessage(BackgroundJobNotificationPayload payload) {
        StringBuilder sb = new StringBuilder();
        sb.append("<background-result jobId=\"").append(safe(payload.getJobId()))
                .append("\" callId=\"").append(safe(payload.getCallId()))
                .append("\" tool=\"").append(safe(payload.getToolName()))
                .append("\" status=\"").append(safe(payload.getStatus())).append("\">\n");
        if (payload.getResultJson() != null && !payload.getResultJson().isBlank()) {
            sb.append(payload.getResultJson());
        } else if (payload.getResultSummary() != null && !payload.getResultSummary().isBlank()) {
            sb.append(payload.getResultSummary());
        } else if (payload.getErrorMessage() != null && !payload.getErrorMessage().isBlank()) {
            sb.append(payload.getErrorMessage());
        }
        sb.append("\n</background-result>");
        return sb.toString();
    }

    private static String safe(String value) {
        return value == null ? "" : value.replace("\"", "'");
    }

    /** Small context helper kept local to avoid depending on scheduler package internals. */
    private static final class PendingWaitWakeContext {
        private static void clear() {
            TenantUtil.stop();
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }
}
