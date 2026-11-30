package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.common.localtool.LocalToolCallDTO;
import com.buukle.agent.common.localtool.LocalToolCallbackDTO;
import com.buukle.agent.common.localtool.LocalToolCatalogSpi;
import com.buukle.agent.common.localtool.LocalToolConstants;
import com.buukle.agent.common.localtool.LocalToolExecutionRequest;
import com.buukle.agent.common.localtool.LocalToolExecutionSpi;
import com.buukle.agent.common.localtool.LocalToolPendingStore;
import com.buukle.agent.common.localtool.LocalToolResultPayload;
import com.buukle.agent.common.localtool.LocalToolVO;
import com.buukle.agent.superagent.domain.AgentLocalRuntime;
import com.buukle.agent.superagent.domain.AgentLocalToolRun;
import com.buukle.agent.superagent.dtvo.enums.LocalRuntimeStatus;
import com.buukle.agent.superagent.repository.AgentLocalRuntimeMapper;
import com.buukle.agent.superagent.service.LocalRuntimeStreamService;
import com.buukle.agent.superagent.service.LocalToolRunService;
import com.buukle.agent.superagent.service.event.LocalRuntimeStreamEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Slf4j
@Service
@RequiredArgsConstructor
public class LocalToolExecutionServiceImpl implements LocalToolExecutionSpi {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long ONLINE_TTL_SECONDS = 90;

    private final LocalToolCatalogSpi catalogSpi;
    private final LocalToolRunService runService;
    private final AgentLocalRuntimeMapper runtimeMapper;
    private final LocalRuntimeStreamService streamService;

    @Override
    public String execute(LocalToolExecutionRequest request) {
        if (request == null) {
            return error("local_tool_invalid", "local tool binding is incomplete");
        }
        String toolKey = request.getToolKey();
        if (toolKey == null || toolKey.isBlank()) {
            toolKey = request.getToolName();
        }
        LocalToolVO tool = null;
        if (toolKey != null && !toolKey.isBlank()
                && request.getUsername() != null && !request.getUsername().isBlank()) {
            tool = catalogSpi.findByOwnerAndName(request.getUsername(), toolKey,
                    request.getRuntimeId());
        }
        if (tool == null && request.getToolId() != null && request.getToolId() > 0) {
            // Legacy binding by a concrete device tool id.
            tool = catalogSpi.getTool(request.getToolId());
        }
        if (tool == null || !tool.isEnabled()) {
            return error("local_tool_unavailable",
                    "no online desktop has registered this local tool");
        }
        if (tool.getRuntimeId() == null) {
            return error("local_tool_invalid", "local tool has no device");
        }
        if (!isRuntimeOnline(tool.getRuntimeId())) {
            return error("local_runtime_offline",
                    "desktop runtime is offline; open AgentSphere Desktop and retry");
        }

        String arguments = request.getArgumentsJson() == null || request.getArgumentsJson().isBlank()
                ? "{}" : request.getArgumentsJson();
        AgentLocalToolRun run = runService.create(tool.getRuntimeId(), tool.getId(),
                request.getSessionId(), request.getRunId(), request.getCallId(), arguments);

        String commandId = UUID.randomUUID().toString();
        LocalToolCallDTO command = new LocalToolCallDTO();
        command.setCommandId(commandId);
        command.setRunId(run.getId());
        command.setAgentRunId(request.getRunId());
        command.setSessionId(request.getSessionId());
        command.setCallId(request.getCallId());
        command.setRuntimeId(tool.getRuntimeId());
        command.setToolName(tool.getName());
        command.setArgumentsJson(arguments);
        command.setTimeoutSec(timeoutSeconds(tool));
        command.setAsync(tool.isAsync());

        CompletableFuture<LocalToolCallbackDTO> future = new CompletableFuture<>();
        LocalToolPendingStore.put(commandId, future);
        try {
            streamService.publish(tool.getRuntimeId(), new LocalRuntimeStreamEvent(
                    LocalToolConstants.EVENT_CALL, null, null, command));
            LocalToolCallbackDTO callback = future.get(command.getTimeoutSec(), TimeUnit.SECONDS);
            runService.applyCallback(callback);
            if (LocalToolConstants.STATUS_RUNNING.equals(callback.getStatus())) {
                return running(callback.getJobId(), callback.getSummary());
            }
            if (LocalToolConstants.STATUS_SUCCEEDED.equals(callback.getStatus())) {
                return callback.getResultJson() == null || callback.getResultJson().isBlank()
                        ? success(callback.getSummary())
                        : callback.getResultJson();
            }
            return error(defaultIfBlank(callback.getErrorCode(), "local_tool_failed"),
                    defaultIfBlank(callback.getErrorMessage(), "local tool failed"));
        } catch (TimeoutException e) {
            runService.fail(run.getId(), "local_tool_timeout",
                    "desktop did not return a result in " + command.getTimeoutSec() + "s");
            return error("local_tool_timeout", "desktop local tool timed out");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            runService.fail(run.getId(), "local_tool_interrupted", "interrupted");
            return error("local_tool_interrupted", "local tool was interrupted");
        } catch (Exception e) {
            log.warn("Local tool execution failed: tool={} runtime={}", tool.getName(),
                    tool.getRuntimeId(), e);
            runService.fail(run.getId(), "local_tool_error", e.getMessage());
            return error("local_tool_error", e.getMessage());
        } finally {
            LocalToolPendingStore.remove(commandId);
        }
    }

    private boolean isRuntimeOnline(Long runtimeId) {
        AgentLocalRuntime runtime = runtimeMapper.selectById(runtimeId);
        if (runtime == null || !LocalRuntimeStatus.ACTIVE.equals(runtime.getStatus())) {
            return false;
        }
        return runtime.getLastSeenAt() != null
                && runtime.getLastSeenAt().isAfter(LocalDateTime.now().minusSeconds(ONLINE_TTL_SECONDS));
    }

    private static int timeoutSeconds(LocalToolVO tool) {
        int value = tool.getMaxTimeoutSec() == null
                ? LocalToolConstants.DEFAULT_TIMEOUT_SECONDS : tool.getMaxTimeoutSec();
        return Math.max(1, Math.min(LocalToolConstants.MAX_TIMEOUT_SECONDS, value));
    }

    private static String defaultIfBlank(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }

    private static String success(String summary) {
        LocalToolResultPayload body = new LocalToolResultPayload();
        body.setStatus(LocalToolConstants.STATUS_SUCCEEDED);
        body.setSummary(summary == null ? "" : summary);
        return json(body);
    }

    private static String running(String jobId, String summary) {
        LocalToolResultPayload body = new LocalToolResultPayload();
        body.setStatus(LocalToolConstants.STATUS_RUNNING);
        body.setJobId(jobId);
        body.setSummary(summary == null ? "" : summary);
        return json(body);
    }

    private static String error(String code, String message) {
        LocalToolResultPayload body = new LocalToolResultPayload();
        body.setError(message == null ? code : message);
        body.setErrorCode(code);
        return json(body);
    }

    private static String json(LocalToolResultPayload body) {
        try {
            return JSON.writeValueAsString(body);
        } catch (Exception e) {
            return "{\"error\":\"local tool failed\"}";
        }
    }
}

