package com.buukle.agent.runtime.orchestration.chrome;

import com.buukle.agent.common.chrome.ChromeCallbackDTO;
import com.buukle.agent.common.chrome.ChromeCallbackResultSpi;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.infrastructure.eventbus.RedisEventBus;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.Set;

/**
 * Chrome callback relay: settles the durable background job on whichever replica receives the
 * extension callback. The executing replica no longer needs to hold an in-memory future.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ChromeCallbackRelay {

    /** Values some clients report in {@code method}: the execution mechanism, not the browser action. */
    private static final Set<String> EXECUTION_METHODS = Set.of("dom", "cdp", "scripting", "debugger");

    private final RedisEventBus eventBus;
    private final AgentToolCallRecordSpi toolCallRecordSpi;
    private final BackgroundJobSpi backgroundJobSpi;
    private final ObjectProvider<ChromeCallbackResultSpi> resultRendererProvider;

    @PostConstruct
    public void init() {
        eventBus.subscribe(DistributedRuntimeConstants.TOPIC_CHROME_CALLBACK,
                ChromeCallbackDTO.class, this::onCallback);
    }

    private void onCallback(ChromeCallbackDTO body) {
        if (body == null || body.getCommandId() == null) {
            return;
        }
        BackgroundJobVO job = backgroundJobSpi.get(body.getCommandId());
        if (job == null) {
            log.debug("Chrome callback for unknown job ignored: commandId={}", body.getCommandId());
            return;
        }
        if (BackgroundJobStatus.isTerminalCode(job.getStatus())) {
            log.debug("Chrome callback for already-settled job ignored: commandId={} status={}",
                    body.getCommandId(), job.getStatus());
            return;
        }
        try {
            ChromeCallbackResultSpi renderer = resultRendererProvider.getIfAvailable();
            String resultJson = renderer != null
                    ? renderer.renderCallbackResult(body, job.getRecoveryJson())
                    : fallbackResultJson(body);
            boolean success = body.isSuccess();
            backgroundJobSpi.settle(BackgroundJobResult.builder()
                    .jobId(body.getCommandId())
                    .status(success ? BackgroundJobStatus.SUCCEEDED.name() : BackgroundJobStatus.FAILED.name())
                    .resultJson(resultJson)
                    .resultSummary(buildResultSummary(body, job.getRecoveryJson()))
                    .errorCode(success ? null : body.getErrorCategory())
                    .errorMessage(success ? null : body.getError())
                    .build());
        } catch (Exception e) {
            log.warn("Chrome callback settlement failed: commandId={} error={}", body.getCommandId(), e.getMessage());
        }
        recordExecutionDevice(body);
    }

    /**
     * Action-specific card summary. A single generic "Chrome action completed" made every browser
     * task in a run look identical; include the URL / page title / screenshot dimensions instead.
     */
    static String buildResultSummary(ChromeCallbackDTO body, String recoveryJson) {
        if (body == null) {
            return "Chrome action failed";
        }
        if (!body.isSuccess()) {
            String error = body.getError();
            return error != null && !error.isBlank() ? error : "Chrome action failed";
        }
        String action = actionOf(body, recoveryJson);
        JsonNode data = body.getData() == null
                ? JsonUtils.getMapper().createObjectNode()
                : JsonUtils.getMapper().valueToTree(body.getData());
        return switch (action) {
            case "navigate" -> {
                String url = text(data, "url");
                yield url == null ? "Page opened" : "Opened " + url;
            }
            case "getContent" -> {
                String title = text(data, "_title");
                yield title == null ? "Page content read" : "Page read: " + title;
            }
            case "screenshot" -> screenshotSummary(data.path("screenshot"));
            case "" -> "Chrome action completed";
            default -> "Chrome " + action + " completed";
        };
    }

    /**
     * Resolve the action name. The recovery failKey is authoritative because some clients report
     * {@code method} as the execution mechanism (desktop embedded browser sends dom/cdp/scripting/
     * debugger) instead of the action (navigate/getContent/screenshot/click...).
     */
    private static String actionOf(ChromeCallbackDTO body, String recoveryJson) {
        String recoveryAction = actionFromRecovery(recoveryJson);
        if (!recoveryAction.isBlank()) {
            return recoveryAction;
        }
        String method = body.getMethod();
        if (method == null || method.isBlank() || EXECUTION_METHODS.contains(method)) {
            return "";
        }
        return method;
    }

    private static String actionFromRecovery(String recoveryJson) {
        if (recoveryJson == null || recoveryJson.isBlank()) {
            return "";
        }
        try {
            String failKey = JsonUtils.getMapper().readTree(recoveryJson).path("failKey").asText("");
            String[] parts = failKey.split("\\|", -1);
            return parts.length > 3 ? parts[3] : "";
        } catch (Exception e) {
            return "";
        }
    }

    private static String screenshotSummary(JsonNode shot) {
        int width = shot.path("width").asInt(0);
        int height = shot.path("height").asInt(0);
        String contentType = shot.path("contentType").asText("");
        String size = width > 0 && height > 0 ? width + "x" + height : "";
        String format = contentType.startsWith("image/")
                ? contentType.substring("image/".length()).toUpperCase(Locale.ROOT) : "";
        StringBuilder summary = new StringBuilder("Screenshot");
        if (!size.isEmpty()) {
            summary.append(' ').append(size);
        }
        if (!format.isEmpty()) {
            summary.append(" (").append(format).append(')');
        }
        return summary.toString();
    }

    private static String text(JsonNode data, String field) {
        String value = data.path(field).asText("");
        return value.isBlank() ? null : value;
    }

    private static String fallbackResultJson(ChromeCallbackDTO body) {
        return body.isSuccess()
                ? "{\"success\":true}"
                : "{\"success\":false,\"errorMessage\":" + com.buukle.agent.util.json.JsonUtils.toJson(body.getError()) + "}";
    }

    /** Record which browser executed this tool call; skipped when the extension omits device info (older versions). */
    private void recordExecutionDevice(ChromeCallbackDTO body) {
        if (body.getRunId() == null || body.getCallId() == null || body.getDeviceId() == null) {
            return;
        }
        try {
            toolCallRecordSpi.updateExecutionDevice(body.getRunId(), body.getCallId(),
                    body.getDeviceId(), body.getDeviceName(), body.getSource());
        } catch (Exception e) {
            log.warn("Record execution device failed: runId={}, callId={}, device={}",
                    body.getRunId(), body.getCallId(), body.getDeviceId(), e);
        }
    }
}
