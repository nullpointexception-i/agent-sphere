package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

/**
 * Cross-replica listener for settled background jobs.
 *
 * <p>Only explicit BACKGROUND jobs emit a notification; SYNC jobs settle without one. The winner of
 * the notification claim delivers the durable notification exactly once.
 */
@Slf4j
@Component
public class BackgroundJobNotificationListener {

    private final RedissonClient eventBusClient;
    private final BackgroundJobSpi backgroundJobSpi;
    private final BackgroundNotificationDeliveryService deliveryService;

    public BackgroundJobNotificationListener(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient,
            BackgroundJobSpi backgroundJobSpi,
            BackgroundNotificationDeliveryService deliveryService) {
        this.eventBusClient = eventBusClient;
        this.backgroundJobSpi = backgroundJobSpi;
        this.deliveryService = deliveryService;
    }

    @PostConstruct
    public void init() {
        try {
            // The settle publisher writes with eventBusRedissonClient (JsonJacksonCodec). Subscribing
            // through the default primary client would use a different codec and silently drop every
            // message, leaving the durable notification stuck in PENDING forever.
            RTopic topic = eventBusClient.getTopic(
                    DistributedRuntimeConstants.TOPIC_BACKGROUND_JOB_SETTLED,
                    eventBusClient.getConfig().getCodec());
            topic.addListener(BackgroundJobSettledMessage.class,
                    (channel, message) -> onSettled(message));
        } catch (Exception e) {
            log.warn("Background job settled subscription failed: {}", e.getMessage());
        }
    }

    void onSettled(BackgroundJobSettledMessage message) {
        if (message == null || message.getJobId() == null || message.getNotificationId() == null) {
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
