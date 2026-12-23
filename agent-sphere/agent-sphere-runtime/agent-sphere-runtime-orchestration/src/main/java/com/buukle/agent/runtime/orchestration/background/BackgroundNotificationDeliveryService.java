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
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.kernel.constants.RuntimeEventTypeConstant;
import com.buukle.agent.runtime.kernel.port.vo.PreparedAttachment;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import com.buukle.agent.util.TextSanitizer;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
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
    private final UserSpi userSpi;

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
        List<PreparedAttachment> attachments = screenshotAttachments(payload);
        Long sessionId = notification.getSessionId();
        RunVO active = runSpi.findActiveRun(sessionId);
        if (active != null) {
            queueForActiveSession(sessionId, message, attachments);
            // An active run picks queued input at its next boundary (or the wait wake resumes it);
            // never start a second run context here.
            return;
        }
        // Manual stop is a durable notification too: an idle session should receive the cancellation
        // promptly instead of waiting for the next user message (internal teardown uses quiet cancel
        // and never reaches this delivery path).
        submitNewRun(notification, payload, message, sessionId, attachments);
    }

    private void queueForActiveSession(Long sessionId, String message, List<PreparedAttachment> attachments) {
        // The listener thread has no request context; rebuild the session tenant before the
        // durable inbox insert so audit/tenant columns and queries match the session.
        TenantUtil.stop();
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
        try {
            SessionVO session = sessionSpi.getSessionShared(sessionId);
            if (session != null) {
                String createdBy = session.getCreatedBy();
                if (session.getTenantId() != null) {
                    TenantContext.set(session.getTenantId());
                    TenantScopeHolder.start(TenantScope.tenantOnly(session.getTenantId(), createdBy));
                }
                if (createdBy != null && !createdBy.isBlank()) {
                    AuthContext.setUsername(createdBy);
                    restoreOwnerUserId(createdBy);
                }
            }
            inputManager.queue(sessionId, message, null, false, attachments, null);
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }

    private void submitNewRun(SessionNotificationVO notification, BackgroundJobNotificationPayload payload,
                              String message, Long sessionId, List<PreparedAttachment> attachments) {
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
                restoreOwnerUserId(createdBy);
            }
            CreateRunDTO dto = new CreateRunDTO();
            dto.setSessionId(sessionId);
            dto.setUserMessage(message);
            dto.setType(RunType.AUTO);
            dto.setRunMode(RunMode.from(session.getRunMode()).name());
            dto.setPromptSource("BACKGROUND");
            RunVO run = runSpi.createRun(dto);
            run.setPromptSource("BACKGROUND");
            eventPublisher.publishEvent(new RuntimeEventVO(
                    RunStatus.PENDING,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(run.getId())
                            .jobId(payload.getJobId())
                            .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + run.getId())
                            .build()));
            orchestrator.asyncHandleUserMessage(run, sessionId, message, null, false, attachments);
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
            log.warn("Failed to resolve background-notification owner userId: username={}, error={}",
                    username, e.getMessage());
        }
    }

    /**
     * Browser screenshots arrive as {@code data.screenshot} in the job result. Attach the image
     * (by fileKey) to the notification so the model receives a real image observation instead of
     * only metadata; the kernel resolves the bytes lazily when assembling model messages.
     */
    static List<PreparedAttachment> screenshotAttachments(BackgroundJobNotificationPayload payload) {
        String resultJson = payload == null ? null : payload.getResultJson();
        if (resultJson == null || resultJson.isBlank()) {
            return List.of();
        }
        try {
            JsonNode shot = JsonUtils.getMapper().readTree(resultJson)
                    .path("data").path("screenshot");
            String fileKey = shot.path("fileKey").asText("");
            if (fileKey.isBlank()) {
                return List.of();
            }
            String contentType = shot.path("contentType").asText(null);
            return List.of(new PreparedAttachment(fileKey, contentType));
        } catch (Exception e) {
            log.warn("Background screenshot attachment parse failed: jobId={} error={}",
                    payload.getJobId(), e.getMessage());
            return List.of();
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
