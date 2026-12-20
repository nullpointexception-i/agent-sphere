package com.buukle.agent.device.service.impl;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecutionRequest;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolResultPayload;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolExecutionSpi;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.dtvo.DevicePresence;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.dtvo.enums.DeviceDriverState;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobChannel;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class DeviceToolExecutionServiceImpl implements LocalToolExecutionSpi {

    private static final ObjectMapper JSON = new ObjectMapper();
    /** Grace beyond the executor timeout so a timeout-to-background promotion callback settles first. */
    private static final long SYNC_RESULT_GRACE_MS = 5_000L;

    private final LocalToolCatalogSpi catalogSpi;
    private final DeviceToolRunService runService;
    private final AgentDeviceConnectionMapper connectionMapper;
    private final DeviceConnectionStreamService streamService;
    private final BackgroundJobSpi backgroundJobSpi;

    @Override
    public String execute(LocalToolExecutionRequest request) {
        if (request == null) {
            return error("local_tool_invalid", "local tool binding is incomplete");
        }
        String toolKey = request.getToolKey();
        if (toolKey == null || toolKey.isBlank()) {
            toolKey = request.getToolName();
        }

        if (request.getConnectionId() != null) {
            String error = connectionError(request.getConnectionId());
            if (error != null) {
                return error;
            }
        }

        LocalToolVO tool = null;
        if (toolKey != null && !toolKey.isBlank()
                && request.getUsername() != null && !request.getUsername().isBlank()) {
            tool = catalogSpi.findByOwnerAndName(request.getUsername(), toolKey,
                    request.getConnectionId());
        }
        if (tool == null && request.getToolId() != null && request.getToolId() > 0) {
            // Legacy binding by a concrete device tool id.
            tool = catalogSpi.getTool(request.getToolId());
        }
        if (tool == null || !tool.isEnabled()) {
            return error("local_tool_unavailable",
                    "no online desktop has registered this local tool");
        }
        if (tool.getConnectionId() == null) {
            return error(LocalToolConstants.ERROR_CONNECTION_NOT_BOUND,
                    "local tool has no device connection");
        }
        AgentDeviceConnection connection = connectionMapper.selectById(tool.getConnectionId());
        String connectionError = connectionError(connection);
        if (connectionError != null) {
            return connectionError;
        }

        String arguments = request.getArgumentsJson() == null || request.getArgumentsJson().isBlank()
                ? "{}" : request.getArgumentsJson();
        AgentDeviceToolRun run = runService.create(tool.getConnectionId(), connection.getDeviceId(),
                tool.getId(), request.getSessionId(), request.getRunId(), request.getCallId(), arguments);

        String commandId = UUID.randomUUID().toString();
        int timeoutSec = timeoutSeconds(tool);
        LocalToolCallDTO command = new LocalToolCallDTO();
        command.setCommandId(commandId);
        command.setRunId(run.getId());
        command.setAgentRunId(request.getRunId());
        command.setSessionId(request.getSessionId());
        command.setCallId(request.getCallId());
        command.setConnectionId(tool.getConnectionId());
        command.setToolName(tool.getName());
        command.setArgumentsJson(arguments);
        command.setTimeoutSec(timeoutSec);
        command.setAsync(tool.isAsync());

        String displayName = tool.getDisplayName() != null && !tool.getDisplayName().isBlank()
                ? tool.getDisplayName() : tool.getName();
        boolean asyncTool = tool.isAsync();
        String deliveryMode = asyncTool
                ? BackgroundJobConstants.DELIVERY_MODE_BACKGROUND
                : BackgroundJobConstants.DELIVERY_MODE_SYNC;
        BackgroundJobVO job = backgroundJobSpi.start(BackgroundJobStartCommand.builder()
                .jobId(commandId)
                .sessionId(request.getSessionId())
                .runId(request.getRunId())
                .callId(request.getCallId())
                .toolName(tool.getName())
                .displayNameCn(displayName)
                .displayNameEn(displayName)
                .channel(BackgroundJobChannel.LOCAL_DEVICE.name())
                .connectionId(tool.getConnectionId())
                .deviceId(connection.getDeviceId())
                .toolId(tool.getId())
                .argumentsJson(arguments)
                .timeoutSeconds((long) timeoutSec)
                .deliveryMode(deliveryMode)
                .build());

        try {
            streamService.publish(tool.getConnectionId(), new DeviceConnectionStreamEvent(
                    LocalToolConstants.EVENT_CALL, null, null, command));
        } catch (Exception e) {
            log.warn("Local tool command dispatch failed: tool={} connection={} jobId={}",
                    tool.getName(), tool.getConnectionId(), commandId, e);
            backgroundJobSpi.settle(BackgroundJobResult.builder()
                    .jobId(commandId)
                    .status(BackgroundJobStatus.FAILED.name())
                    .resultJson(error("local_tool_dispatch_failed", e.getMessage()))
                    .resultSummary(e.getMessage())
                    .errorCode("local_tool_dispatch_failed")
                    .errorMessage(e.getMessage())
                    .build());
        }
        String returnedJobId = job != null && job.getJobId() != null && !job.getJobId().isBlank()
                ? job.getJobId() : commandId;
        if (asyncTool) {
            return running(returnedJobId, BackgroundJobConstants.DETACHED_RECEIPT_MESSAGE);
        }
        return awaitSyncResult(returnedJobId, timeoutSec);
    }

    private String awaitSyncResult(String jobId, int timeoutSec) {
        // Give the executor a short grace beyond its own timeout so its terminal callback or
        // auto-background promotion settles first; the backend cancel path remains the fallback
        // for unresponsive executors.
        long waitMs = Math.max(1000L, Math.min((long) timeoutSec * 1000L + SYNC_RESULT_GRACE_MS, 55_000L));
        SyncWaitOutcome outcome = backgroundJobSpi.awaitSyncOutcome(jobId, waitMs);
        if (outcome instanceof SyncWaitOutcome.Detached) {
            return running(jobId, BackgroundJobConstants.DETACHED_RECEIPT_MESSAGE);
        }
        if (outcome instanceof SyncWaitOutcome.TimedOut) {
            return error(BackgroundJobConstants.TOOL_TIMEOUT_CODE, BackgroundJobConstants.TOOL_TIMEOUT_MESSAGE);
        }
        BackgroundJobVO settled = outcome instanceof SyncWaitOutcome.Terminal terminal ? terminal.job() : null;
        if (settled != null && BackgroundJobStatus.isTerminalCode(settled.getStatus())) {
            if (BackgroundJobStatus.SUCCEEDED.name().equals(settled.getStatus())) {
                String result = firstNonBlank(settled.getResultJson(), settled.getResultSummary());
                return result != null ? result : success("");
            }
            if (settled.getResultJson() != null && !settled.getResultJson().isBlank()) {
                return settled.getResultJson();
            }
            if (BackgroundJobStatus.TIMED_OUT.name().equals(settled.getStatus())) {
                return error(BackgroundJobConstants.TOOL_TIMEOUT_CODE, BackgroundJobConstants.TOOL_TIMEOUT_MESSAGE);
            }
            if (BackgroundJobStatus.CANCELLED.name().equals(settled.getStatus())) {
                return error(BackgroundJobConstants.TOOL_CANCELLED_CODE, BackgroundJobConstants.TOOL_CANCELLED_MESSAGE);
            }
            String code = settled.getErrorCode() != null && !settled.getErrorCode().isBlank()
                    ? settled.getErrorCode() : BackgroundJobConstants.UNKNOWN_ERROR;
            String message = settled.getErrorMessage() != null && !settled.getErrorMessage().isBlank()
                    ? settled.getErrorMessage() : code;
            return error(code, message);
        }
        return error(BackgroundJobConstants.TOOL_TIMEOUT_CODE, BackgroundJobConstants.TOOL_TIMEOUT_MESSAGE);
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }

    private String connectionError(Long connectionId) {
        if (connectionId == null) {
            return error(LocalToolConstants.ERROR_CONNECTION_NOT_BOUND,
                    "local tool has no device connection");
        }
        return connectionError(connectionMapper.selectById(connectionId));
    }

    private String connectionError(AgentDeviceConnection connection) {
        if (connection == null) {
            return error(LocalToolConstants.ERROR_CONNECTION_NOT_BOUND,
                    "device connection does not exist");
        }
        if (!DeviceConnectionStatus.ACTIVE.equals(connection.getStatus())) {
            return error(LocalToolConstants.ERROR_CONNECTION_DISABLED,
                    "device connection is disabled");
        }
        if (!DevicePresence.online(connection.getStatus(), connection.getLastSeenAt(),
                LocalDateTime.now())) {
            return error(LocalToolConstants.ERROR_CONNECTION_OFFLINE,
                    "device connection is offline; open AgentSphere Desktop and retry");
        }
        String driverState = connection.getDriverState();
        if (driverState != null && !driverState.isBlank()
                && !DeviceDriverState.usable(driverState)) {
            return error(LocalToolConstants.ERROR_DRIVER_UNAVAILABLE,
                    "desktop driver is not ready: " + driverState);
        }
        return null;
    }

    private static int timeoutSeconds(LocalToolVO tool) {
        int value = tool.getMaxTimeoutSec() == null
                ? LocalToolConstants.DEFAULT_TIMEOUT_SECONDS : tool.getMaxTimeoutSec();
        int max = tool.isAsync()
                ? LocalToolConstants.MAX_BACKGROUND_TIMEOUT_SECONDS
                : LocalToolConstants.MAX_TIMEOUT_SECONDS;
        return Math.max(1, Math.min(max, value));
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
