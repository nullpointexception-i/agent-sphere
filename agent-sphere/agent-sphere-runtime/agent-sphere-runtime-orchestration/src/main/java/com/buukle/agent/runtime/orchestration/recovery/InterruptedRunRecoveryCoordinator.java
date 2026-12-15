package com.buukle.agent.runtime.orchestration.recovery;

import com.buukle.agent.common.event.InterruptedRunRecoveryEvent;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.runtime.kernel.constants.RuntimeEventTypeConstant;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.orchestration.orchestrator.RuntimeOrchestrator;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBucket;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

/**
 * Handles runs whose owner replica disappeared. By default a restart does NOT re-run interrupted
 * work: the run is settled as FAILED with an explicit service-restarted reason (cost and side
 * effects stay bounded even with many sessions). Opt-in automatic resume is available via config.
 */
@Slf4j
@Component
public class InterruptedRunRecoveryCoordinator {

    private static final String LOCK_PREFIX = "run-recovery:";
    private static final long LOCK_LEASE_SECONDS = 60;
    private static final String CLAIM_PREFIX = "run-recovery:claimed:";
    private static final String INTERRUPTED_MESSAGE = "Service restarted before the run completed; please retry";

    private final RedissonClient redissonClient;
    private final RunSpi runSpi;
    private final RuntimeOrchestrator orchestrator;
    private final ApplicationEventPublisher eventPublisher;
    private final boolean autoRecoverOnRestart;

    public InterruptedRunRecoveryCoordinator(
            RedissonClient redissonClient,
            RunSpi runSpi,
            RuntimeOrchestrator orchestrator,
            ApplicationEventPublisher eventPublisher,
            @Value("${buukle.agent.background-job.auto-recover-on-restart:false}")
            boolean autoRecoverOnRestart) {
        this.redissonClient = redissonClient;
        this.runSpi = runSpi;
        this.orchestrator = orchestrator;
        this.eventPublisher = eventPublisher;
        this.autoRecoverOnRestart = autoRecoverOnRestart;
    }

    @EventListener
    public void onInterruptedRun(InterruptedRunRecoveryEvent event) {
        Long runId = event.runId();
        Long sessionId = event.sessionId();
        if (runId == null || sessionId == null) {
            return;
        }
        RBucket<String> claim = redissonClient.getBucket(CLAIM_PREFIX + runId);
        if (!claim.setIfAbsent("1", Duration.ofMinutes(2))) {
            return;
        }
        RLock lock = redissonClient.getLock(LOCK_PREFIX + runId);
        boolean locked = false;
        try {
            locked = lock.tryLock(0, LOCK_LEASE_SECONDS, TimeUnit.SECONDS);
            if (!locked) {
                return;
            }
            if (redissonClient.getBucket(
                    DistributedRuntimeConstants.sessionOwnerKey(sessionId)).isExists()) {
                return;
            }
            RunVO run = runSpi.getRun(runId);
            if (run == null || !RunStatus.RUNNING.name().equals(run.getStatus())) {
                return;
            }
            if (runSpi.existsRunAfterId(sessionId, runId)) {
                log.warn("Interrupted run {} has a newer run; skip recovery", runId);
                return;
            }
            redissonClient.getBucket(DistributedRuntimeConstants.sessionStateKey(sessionId)).delete();
            if (autoRecoverOnRestart) {
                orchestrator.asyncResumeInterruptedRun(run, sessionId);
                return;
            }
            // Default: do not replay history/tools/LLM. Settle terminal state lazily and visibly.
            run.setStatus(RunStatus.FAILED.name());
            run.setErrorMessage(INTERRUPTED_MESSAGE);
            runSpi.updateRun(run);
            eventPublisher.publishEvent(new RuntimeEventVO(
                    RunStatus.FAILED,
                    RuntimeEventDataVO.builder()
                            .sessionId(sessionId)
                            .runId(runId)
                            .errorMessage(INTERRUPTED_MESSAGE)
                            .publishId(RuntimeEventTypeConstant.PUBLISH_ID_RUN + runId)
                            .build()));
            log.warn("Interrupted run {} (session {}) marked FAILED without automatic recovery", runId, sessionId);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("Interrupted run recovery handling failed: run={}", runId, e);
        } finally {
            if (locked && lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
    }
}
