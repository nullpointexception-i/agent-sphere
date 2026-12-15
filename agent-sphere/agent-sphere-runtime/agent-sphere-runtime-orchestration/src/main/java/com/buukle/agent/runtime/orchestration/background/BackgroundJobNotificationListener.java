package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.infrastructure.eventbus.RedisEventBus;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/** Cross-replica listener for settled background jobs: claims and delivers the durable notification once. */
@Slf4j
@Component
@RequiredArgsConstructor
public class BackgroundJobNotificationListener {

    private final RedisEventBus eventBus;
    private final BackgroundJobSpi backgroundJobSpi;
    private final BackgroundNotificationDeliveryService deliveryService;

    @PostConstruct
    public void init() {
        eventBus.subscribe(DistributedRuntimeConstants.TOPIC_BACKGROUND_JOB_SETTLED,
                BackgroundJobSettledMessage.class, this::onSettled);
    }

    private void onSettled(BackgroundJobSettledMessage message) {
        if (message == null || message.getNotificationId() == null) {
            return;
        }
        SessionNotificationVO claimed = backgroundJobSpi.claimNotification(message.getNotificationId());
        if (claimed == null) {
            return;
        }
        try {
            deliveryService.deliver(claimed);
            backgroundJobSpi.markNotificationDelivered(claimed.getNotificationId());
        } catch (Exception e) {
            backgroundJobSpi.requeueNotification(claimed.getNotificationId());
            log.warn("Background notification delivery failed: notificationId={} jobId={} error={}",
                    claimed.getNotificationId(), message.getJobId(), e.getMessage());
        }
    }
}
