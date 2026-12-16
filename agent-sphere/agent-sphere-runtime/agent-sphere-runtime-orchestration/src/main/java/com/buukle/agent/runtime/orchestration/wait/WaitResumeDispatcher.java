package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.common.event.RunParkedEvent;
import com.buukle.agent.common.constant.RunSuspensionConstants;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/**
 * Converts "run parked + at least one READY condition" into one claimed resume attempt.
 * It never cancels a condition because the run is not parked yet; READY conditions simply wait for park.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WaitResumeDispatcher {

    private static final long LEASE_MILLIS = 60_000L;
    private static final String REPLICA_ID = UUID.randomUUID().toString();

    private final PendingWaitSpi pendingWaitSpi;
    private final RunSuspensionSpi runSuspensionSpi;
    private final ChatRuntimeService chatRuntimeService;

    @EventListener
    public void onRunParked(RunParkedEvent event) {
        if (event == null || event.getSuspensionId() == null) {
            return;
        }
        dispatch(event.getSuspensionId());
    }

    @EventListener
    public void onSuspensionReady(com.buukle.agent.common.event.SuspensionReadyEvent event) {
        if (event == null || event.getSuspensionId() == null) {
            return;
        }
        dispatch(event.getSuspensionId());
    }

    public boolean dispatch(Long suspensionId) {
        if (suspensionId == null) {
            return false;
        }
        try {
            List<PendingWaitVO> ready = pendingWaitSpi.listReadyBySuspension(suspensionId);
            if (ready == null || ready.isEmpty()) {
                return false;
            }
            RunSuspensionVO claimed = runSuspensionSpi.claimForDispatch(suspensionId, REPLICA_ID, LEASE_MILLIS);
            if (claimed == null) {
                return false;
            }
            Long triggerId = claimed.getTriggerWaitId();
            PendingWaitVO trigger = null;
            if (triggerId != null) {
                trigger = pendingWaitSpi.getById(triggerId);
            }
            if (trigger == null) {
                PendingWaitWakeScheduler.clearInheritedContext();
                runSuspensionSpi.releaseClaim(suspensionId, "trigger condition unreadable");
                return false;
            }
            try {
                chatRuntimeService.applySuspensionResume(claimed, trigger);
                return true;
            } catch (Exception e) {
                log.warn("Suspension resume apply failed: suspensionId={} runId={} error={}",
                        suspensionId, claimed.getRunId(), e.getMessage());
                runSuspensionSpi.releaseClaim(suspensionId, e.getMessage());
                return false;
            }
        } catch (Exception e) {
            log.warn("Suspension dispatch failed: suspensionId={} error={}", suspensionId, e.getMessage());
            return false;
        }
    }
}
