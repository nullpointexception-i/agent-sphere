package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import com.buukle.agent.runtime.orchestration.wait.PendingWaitWakeScheduler;
import com.buukle.agent.runtime.orchestration.wait.WaitResumeDispatcher;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Cross-replica listener for settled background jobs.
 *
 * <p>If a run is suspended in {@code wait(jobId)} for this job, the winner of the notification claim resumes
 * that run with the job result as the wait tool result and suppresses the separate notification (otherwise
 * the same result would reach the model twice). Otherwise the durable notification is delivered as before.
 */
@Slf4j
@Component
public class BackgroundJobNotificationListener {

    private final RedissonClient eventBusClient;
    private final BackgroundJobSpi backgroundJobSpi;
    private final BackgroundNotificationDeliveryService deliveryService;
    private final PendingWaitSpi pendingWaitSpi;
    private final PendingWaitWakeScheduler waitWakeScheduler;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private WaitResumeDispatcher waitResumeDispatcher;

    public BackgroundJobNotificationListener(
            @Qualifier("eventBusRedissonClient") RedissonClient eventBusClient,
            BackgroundJobSpi backgroundJobSpi,
            BackgroundNotificationDeliveryService deliveryService,
            PendingWaitSpi pendingWaitSpi,
            PendingWaitWakeScheduler waitWakeScheduler) {
        this.eventBusClient = eventBusClient;
        this.backgroundJobSpi = backgroundJobSpi;
        this.deliveryService = deliveryService;
        this.pendingWaitSpi = pendingWaitSpi;
        this.waitWakeScheduler = waitWakeScheduler;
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
        if (message == null || message.getJobId() == null) {
            return;
        }
        if (message.getNotificationId() == null) {
            // Terminal without a model notification (cancel/interrupted): still wake wait(jobId) runs.
            wakeJobWaits(message.getJobId());
            return;
        }
        SessionNotificationVO claimed = backgroundJobSpi.claimNotification(message.getNotificationId());
        if (claimed == null) {
            return;
        }
        try {
            if (wakeJobWaits(message.getJobId())) {
                // The suspended run already received the job result as its wait tool result.
                backgroundJobSpi.markNotificationDelivered(claimed.getNotificationId());
                return;
            }
            deliveryService.deliver(claimed);
            backgroundJobSpi.markNotificationDelivered(claimed.getNotificationId());
        } catch (Exception e) {
            backgroundJobSpi.requeueNotification(claimed.getNotificationId());
            log.warn("Background notification delivery failed: notificationId={} jobId={} error={}",
                    claimed.getNotificationId(), message.getJobId(), e.getMessage());
        }
    }

    /** @return true when this call claimed and resumed at least one waiting run */
    private boolean wakeJobWaits(String jobId) {
        PendingWaitWakeScheduler.clearInheritedContext();
        List<PendingWaitVO> waits;
        try {
            waits = pendingWaitSpi.listPendingByJobId(jobId);
        } catch (Exception e) {
            log.warn("List pending job waits failed: jobId={} error={}", jobId, e.getMessage());
            return false;
        }
        if (waits == null || waits.isEmpty()) {
            return false;
        }
        boolean hasNewWait = waits.stream().anyMatch(w -> w != null && w.getSuspensionId() != null);
        String resultJson = null;
        if (hasNewWait) {
            BackgroundJobVO job = backgroundJobSpi.get(jobId);
            if (job != null) {
                resultJson = job.getResultJson() != null ? job.getResultJson()
                        : (job.getResultSummary() != null ? job.getResultSummary() : job.getErrorMessage());
            }
        }
        boolean woke = false;
        for (PendingWaitVO wait : waits) {
            if (wait == null || wait.getId() == null) {
                continue;
            }
            try {
                if (wait.getSuspensionId() != null) {
                    boolean ready = WaitConstants.READY_STATUS.equals(wait.getStatus())
                            || pendingWaitSpi.triggerReady(wait.getId(), WaitConstants.OUTCOME_SETTLED, resultJson);
                    if (ready) {
                        woke = true;
                        if (waitResumeDispatcher != null) {
                            waitResumeDispatcher.dispatch(wait.getSuspensionId());
                        }
                    }
                } else if (waitWakeScheduler.wakeNow(wait.getId())) {
                    woke = true;
                }
            } catch (Exception e) {
                log.warn("Wake pending job wait failed: waitId={} jobId={} error={}",
                        wait.getId(), jobId, e.getMessage());
            }
        }
        return woke;
    }
}
