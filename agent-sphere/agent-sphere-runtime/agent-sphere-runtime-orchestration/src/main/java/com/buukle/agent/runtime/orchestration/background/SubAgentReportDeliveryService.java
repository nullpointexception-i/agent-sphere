package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.constant.RunMode;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.instance.dtvo.dto.CreateRunDTO;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.enums.RunType;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.SubAgentReportVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.SubAgentReportSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.kernel.constants.RuntimeEventTypeConstant;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.runner.support.SessionInputManager;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import com.buukle.agent.runtime.orchestration.wait.WaitResumeDispatcher;
import com.buukle.agent.util.TextSanitizer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Delivers durable sub-agent completion reports into the parent session inbox.
 *
 * <p>A report is claimed with a DB CAS, rendered as a synthetic {@code <background-result>} message,
 * queued into an active parent run, or starts a new BACKGROUND run when the parent session is idle.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SubAgentReportDeliveryService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String KIND_GROUP = "subagent-group";
    private static final String KIND_SUBAGENT = "subagent";
    private static final String STATUS_COMPLETED = "COMPLETED";
    private static final String STATUS_PARTIAL = "PARTIAL";
    private static final String STATUS_CANCELLED = "CANCELLED";
    private static final String STATE_COMPLETED = "completed";
    private static final String STATE_ERROR = "error";
    private static final String STATE_CANCELLED = "cancelled";
    private static final String NO_TEXT = "Subagent completed without a text response.";
    private static final String PROMPT_SOURCE_BACKGROUND = "BACKGROUND";
    private static final String TEXT_COMPLETED = "completed";
    private static final String TEXT_ERROR = "error";
    private static final String TEXT_CANCELLED = "cancelled";
    private static final int BATCH_LIMIT = 20;
    private static final int STALE_DISPATCH_SECONDS = 60;

    private static final String JSON_KIND = "kind";
    private static final String JSON_STATUS = "status";
    private static final String JSON_RESULT = "result";
    private static final String JSON_ERROR = "error";
    private static final String JSON_CATEGORY = "category";
    private static final String JSON_MESSAGE = "message";
    private static final String JSON_SUB_AGENT_RUN_ID = "subAgentRunId";
    private static final String JSON_TASK_KEY = "taskKey";
    private static final String JSON_DISPLAY_NAME = "displayName";
    private static final String JSON_GROUP_ID = "groupId";
    private static final String JSON_RESULTS = "results";
    private static final String JSON_OVERALL = "overall";
    private static final String JSON_TOTAL = "total";
    private static final String JSON_COMPLETED = "completed";
    private static final String JSON_FAILED = "failed";
    private static final String JSON_KEY = "key";

    private final SubAgentReportSpi reportSpi;
    private final RunSpi runSpi;
    private final SessionSpi sessionSpi;
    private final SessionInputManager inputManager;
    private final RuntimeOrchestrator orchestrator;
    private final ApplicationEventPublisher eventPublisher;
    private final PendingWaitSpi pendingWaitSpi;
    private final WaitResumeDispatcher waitResumeDispatcher;
    private final UserSpi userSpi;

    @Scheduled(fixedDelayString = "${buukle.agent.subagent.report-poll-ms:500}")
    public void pollReports() {
        try {
            int recovered = reportSpi.requeueStale(STALE_DISPATCH_SECONDS);
            if (recovered > 0) {
                log.warn("Requeued {} stale sub-agent report(s)", recovered);
            }
        } catch (Exception e) {
            log.warn("Sub-agent report stale sweep failed: {}", e.getMessage());
        }
        deliverPending();
    }

    /** Delivers one batch of pending reports; public for tests and manual recovery triggers. */
    public int deliverPending() {
        int delivered = 0;
        try {
            List<SubAgentReportVO> pending = reportSpi.listPending(BATCH_LIMIT);
            if (pending == null || pending.isEmpty()) {
                return 0;
            }
            for (SubAgentReportVO candidate : pending) {
                SubAgentReportVO claimed = reportSpi.claim(candidate.getReportId());
                if (claimed == null) {
                    continue;
                }
                try {
                    deliver(claimed);
                    reportSpi.markDelivered(claimed.getReportId());
                    delivered++;
                } catch (Exception e) {
                    reportSpi.requeue(claimed.getReportId(), String.valueOf(e.getMessage()));
                    log.warn("Sub-agent report delivery failed: reportId={} error={}",
                            claimed.getReportId(), e.getMessage());
                }
            }
        } catch (Exception e) {
            log.warn("Sub-agent report poll failed: {}", e.getMessage());
        }
        return delivered;
    }

    /** Delivers one claimed report. Missing parent sessions are treated as acknowledged (nothing to wake). */
    public void deliver(SubAgentReportVO report) {
        if (report == null || report.getParentSessionId() == null) {
            return;
        }
        String message = TextSanitizer.sanitize(renderMessage(report));
        Long sessionId = report.getParentSessionId();
        SessionVO session = sessionSpi.getSession(sessionId);
        if (session == null) {
            log.warn("Sub-agent report parent session missing: reportId={} sessionId={}",
                    report.getReportId(), sessionId);
            return;
        }
        RunVO active = runSpi.findActiveRun(sessionId);
        if (active != null) {
            queueForActiveSession(sessionId, message);
            wakeWaitingParent(active.getId());
            log.info("Sub-agent report queued for active parent run: reportId={} sessionId={} runId={}",
                    report.getReportId(), sessionId, active.getId());
            return;
        }
        submitNewRun(report, sessionId, message);
    }

    /** Wakes a parent parked in the built-in wait tool so the queued background result is consumed promptly. */
    private void wakeWaitingParent(Long runId) {
        if (runId == null || pendingWaitSpi == null) {
            return;
        }
        try {
            List<PendingWaitVO> waits = pendingWaitSpi.listPendingByRunId(runId);
            if (waits == null) {
                return;
            }
            for (PendingWaitVO wait : waits) {
                if (!WaitConstants.KIND_WAIT.equals(wait.getKind()) || wait.getSuspensionId() == null) {
                    continue;
                }
                if (pendingWaitSpi.triggerReady(wait.getId(), WaitConstants.OUTCOME_ELAPSED, null)
                        && waitResumeDispatcher != null) {
                    waitResumeDispatcher.dispatch(wait.getSuspensionId());
                }
            }
        } catch (Exception e) {
            log.warn("Failed to wake waiting parent run {} for sub-agent report: {}", runId, e.getMessage());
        }
    }

    private void queueForActiveSession(Long sessionId, String message) {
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
            inputManager.queue(sessionId, message, null, false, List.of(), null);
        } finally {
            TenantScopeHolder.clear();
            TenantContext.clear();
            AuthContext.clear();
        }
    }

    private void submitNewRun(SubAgentReportVO report, Long sessionId, String message) {
        try {
            SessionVO session = sessionSpi.getSession(sessionId);
            if (session == null) {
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
            dto.setPromptSource(PROMPT_SOURCE_BACKGROUND);
            RunVO run = runSpi.createRun(dto);
            run.setPromptSource(PROMPT_SOURCE_BACKGROUND);
            eventPublisher.publishEvent(new RuntimeEventVO(
                    RunStatus.PENDING,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(run.getId())
                            .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + run.getId())
                            .build()));
            orchestrator.asyncHandleUserMessage(run, sessionId, message, null, false, List.of());
            log.info("Sub-agent report started new parent run: reportId={} sessionId={} runId={}",
                    report.getReportId(), sessionId, run.getId());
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
            log.warn("Failed to resolve report-delivery owner userId: username={}, error={}",
                    username, e.getMessage());
        }
    }

    private String renderMessage(SubAgentReportVO report) {
        JsonNode payload;
        try {
            payload = JSON.readTree(report.getPayloadJson());
        } catch (Exception e) {
            payload = null;
        }
        if (payload == null || !payload.isObject()) {
            return "<background-result kind=\"subagent\" state=\"" + stateFor(report.getStatus())
                    + "\">\n" + (report.getPayloadJson() != null ? report.getPayloadJson() : "")
                    + "\n</background-result>";
        }
        return KIND_GROUP.equals(report.getKind()) || KIND_GROUP.equals(payload.path(JSON_KIND).asText())
                ? renderGroup(report, payload) : renderSingle(report, payload);
    }

    private String renderSingle(SubAgentReportVO report, JsonNode payload) {
        String status = payload.path(JSON_STATUS).asText(report.getStatus());
        StringBuilder sb = new StringBuilder();
        sb.append("<background-result kind=\"subagent\"")
                .append(" subAgentRunId=\"").append(esc(payload.path(JSON_SUB_AGENT_RUN_ID).asText("")))
                .append("\" status=\"").append(esc(status))
                .append("\" state=\"").append(stateFor(status)).append("\"");
        String taskKey = payload.path(JSON_TASK_KEY).asText("");
        if (!taskKey.isBlank()) {
            sb.append(" taskKey=\"").append(esc(taskKey)).append("\"");
        }
        String displayName = payload.path(JSON_DISPLAY_NAME).asText("");
        if (!displayName.isBlank()) {
            sb.append(" description=\"").append(esc(displayName)).append("\"");
        }
        sb.append(">\n").append(singleBody(payload, status)).append("\n</background-result>");
        return sb.toString();
    }

    private String singleBody(JsonNode payload, String status) {
        if (STATUS_COMPLETED.equals(status) || STATUS_PARTIAL.equals(status)) {
            String result = payload.path(JSON_RESULT).asText("");
            return result.isBlank() ? NO_TEXT : result;
        }
        JsonNode error = payload.path(JSON_ERROR);
        String message = error.path(JSON_MESSAGE).asText("");
        if (!message.isBlank()) {
            return message;
        }
        String category = error.path(JSON_CATEGORY).asText("");
        return category.isBlank() ? status : category;
    }

    private String renderGroup(SubAgentReportVO report, JsonNode payload) {
        String status = payload.path(JSON_OVERALL).path(JSON_STATUS).asText(report.getStatus());
        if (status.isBlank() || "null".equals(status)) {
            status = report.getStatus();
        }
        JsonNode overall = payload.path(JSON_OVERALL);
        StringBuilder sb = new StringBuilder();
        sb.append("<background-result kind=\"subagent-group\"")
                .append(" groupId=\"").append(esc(payload.path(JSON_GROUP_ID).asText(report.getGroupId() != null
                        ? report.getGroupId() : "")))
                .append("\" status=\"").append(esc(status))
                .append("\" state=\"").append(stateFor(status))
                .append("\" total=\"").append(overall.path(JSON_TOTAL).asInt(0))
                .append("\" completed=\"").append(overall.path(JSON_COMPLETED).asInt(0))
                .append("\" failed=\"").append(overall.path(JSON_FAILED).asInt(0))
                .append("\">");
        JsonNode results = payload.path(JSON_RESULTS);
        if (results.isArray()) {
            for (JsonNode lane : results) {
                String laneStatus = lane.path(JSON_STATUS).asText();
                sb.append("\n<subagent-result key=\"").append(esc(lane.path(JSON_KEY).asText("")))
                        .append("\" subAgentRunId=\"").append(esc(lane.path(JSON_SUB_AGENT_RUN_ID).asText("")))
                        .append("\" status=\"").append(esc(laneStatus)).append("\">\n")
                        .append(singleBody(lane, laneStatus))
                        .append("\n</subagent-result>");
            }
        }
        sb.append("\n</background-result>");
        return sb.toString();
    }

    private static String stateFor(String status) {
        if (STATUS_COMPLETED.equals(status) || STATUS_PARTIAL.equals(status)) {
            return STATE_COMPLETED;
        }
        if (STATUS_CANCELLED.equals(status)) {
            return STATE_CANCELLED;
        }
        return STATE_ERROR;
    }

    private static String esc(String value) {
        if (value == null) {
            return "";
        }
        return value.replace("&", "&amp;")
                .replace("\"", "&quot;")
                .replace("<", "&lt;")
                .replace(">", "&gt;");
    }

    /** Kept for parity with background notifications; sub-agent payloads currently have no attachments. */
    public static String statusLabel(String status) {
        if (STATUS_COMPLETED.equals(status) || STATUS_PARTIAL.equals(status)) {
            return TEXT_COMPLETED;
        }
        if (STATUS_CANCELLED.equals(status)) {
            return TEXT_CANCELLED;
        }
        return TEXT_ERROR;
    }
}
