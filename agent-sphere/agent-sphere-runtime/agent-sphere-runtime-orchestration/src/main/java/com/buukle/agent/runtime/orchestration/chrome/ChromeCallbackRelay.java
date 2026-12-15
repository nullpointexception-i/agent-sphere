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
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/**
 * Chrome callback relay: settles the durable background job on whichever replica receives the
 * extension callback. The executing replica no longer needs to hold an in-memory future.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ChromeCallbackRelay {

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
                    .resultSummary(success ? "Chrome action completed" : body.getError())
                    .errorCode(success ? null : body.getErrorCategory())
                    .errorMessage(success ? null : body.getError())
                    .build());
        } catch (Exception e) {
            log.warn("Chrome callback settlement failed: commandId={} error={}", body.getCommandId(), e.getMessage());
        }
        recordExecutionDevice(body);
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
