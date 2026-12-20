package com.buukle.agent.device.service;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.device.service.impl.DeviceToolResultFormatter;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

/** Completes durable local-tool background jobs from desktop callbacks on any replica. */
@Slf4j
@Component
public class DeviceToolCallbackRelay {

    private final RedissonClient eventBusClient;
    private final DeviceToolRunService runService;
    private final BackgroundJobSpi backgroundJobSpi;
    private final DeviceToolResultFormatter resultFormatter;

    public DeviceToolCallbackRelay(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient,
            DeviceToolRunService runService,
            BackgroundJobSpi backgroundJobSpi,
            DeviceToolResultFormatter resultFormatter) {
        this.eventBusClient = eventBusClient;
        this.runService = runService;
        this.backgroundJobSpi = backgroundJobSpi;
        this.resultFormatter = resultFormatter;
    }

    @PostConstruct
    public void subscribe() {
        try {
            RTopic topic = eventBusClient.getTopic(LocalToolConstants.TOPIC_CALLBACK,
                    eventBusClient.getConfig().getCodec());
            topic.addListener(LocalToolCallbackDTO.class, (channel, callback) -> {
                try {
                    handleCallback(callback);
                } catch (Exception e) {
                    log.warn("Local tool callback relay failed: {}", e.getMessage());
                }
            });
        } catch (Exception e) {
            log.warn("Local tool callback relay subscription failed: {}", e.getMessage());
        }
    }

    /**
     * Process one desktop callback. {@code RUNNING + jobId} on a SYNC job is the executor's
     * signal that the launcher handed its remaining descendants to background observation.
     */
    public void handleCallback(LocalToolCallbackDTO callback) {
        if (callback == null || callback.getCommandId() == null) {
            return;
        }
        BackgroundJobVO job = backgroundJobSpi.get(callback.getCommandId());
        if (job == null) {
            // Legacy callback without a durable job: keep updating the device run record only.
            runService.applyCallback(callback);
            return;
        }
        if (BackgroundJobStatus.isTerminalCode(job.getStatus())) {
            log.debug("Local tool callback for settled job ignored: commandId={} status={}",
                    callback.getCommandId(), job.getStatus());
            return;
        }
        runService.applyCallback(callback);
        if (LocalToolConstants.STATUS_RUNNING.equals(callback.getStatus())
                && callback.getJobId() != null) {
            if (BackgroundJobConstants.DELIVERY_MODE_SYNC.equals(job.getDeliveryMode())) {
                backgroundJobSpi.promoteToBackground(callback.getCommandId());
            }
            return;
        }
        boolean success = LocalToolConstants.STATUS_SUCCEEDED.equals(callback.getStatus());
        String resultJson = resultFormatter.render(callback);
        String errorCode = success ? null
                : (callback.getErrorCode() != null && !callback.getErrorCode().isBlank()
                ? callback.getErrorCode() : "local_tool_failed");
        String errorMessage = success ? null
                : (callback.getErrorMessage() != null && !callback.getErrorMessage().isBlank()
                ? callback.getErrorMessage() : "local tool failed");
        backgroundJobSpi.settle(BackgroundJobResult.builder()
                .jobId(callback.getCommandId())
                .status(success ? BackgroundJobStatus.SUCCEEDED.name() : BackgroundJobStatus.FAILED.name())
                .resultJson(resultJson)
                .resultSummary(success ? callback.getSummary() : errorMessage)
                .errorCode(errorCode)
                .errorMessage(errorMessage)
                .build());
    }
}
