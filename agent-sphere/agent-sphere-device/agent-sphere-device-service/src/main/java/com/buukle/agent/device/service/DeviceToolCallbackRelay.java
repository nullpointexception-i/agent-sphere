package com.buukle.agent.device.service;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.device.service.support.LocalToolPendingStore;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

import java.util.Set;

/** Completes pending local tool calls from desktop callbacks on any replica. */
@Slf4j
@Component
public class DeviceToolCallbackRelay {

    private static final Set<String> TERMINAL = Set.of(
            LocalToolConstants.STATUS_SUCCEEDED,
            LocalToolConstants.STATUS_FAILED,
            LocalToolConstants.STATUS_CANCELLED);

    private final RedissonClient eventBusClient;
    private final DeviceToolRunService runService;

    public DeviceToolCallbackRelay(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient,
            DeviceToolRunService runService) {
        this.eventBusClient = eventBusClient;
        this.runService = runService;
    }

    @PostConstruct
    public void subscribe() {
        try {
            RTopic topic = eventBusClient.getTopic(LocalToolConstants.TOPIC_CALLBACK,
                    eventBusClient.getConfig().getCodec());
            topic.addListener(LocalToolCallbackDTO.class, (channel, callback) -> {
                try {
                    if (callback == null || callback.getCommandId() == null) {
                        return;
                    }
                    runService.applyCallback(callback);
                    if (TERMINAL.contains(callback.getStatus())
                            || (LocalToolConstants.STATUS_RUNNING.equals(callback.getStatus())
                            && callback.getJobId() != null)) {
                        LocalToolPendingStore.complete(callback.getCommandId(), callback);
                    }
                } catch (Exception e) {
                    log.warn("Local tool callback relay failed: {}", e.getMessage());
                }
            });
        } catch (Exception e) {
            log.warn("Local tool callback relay subscription failed: {}", e.getMessage());
        }
    }
}
