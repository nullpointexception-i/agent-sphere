package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.device.spi.DeviceTaskPort;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.superagent.repository.AgentEventDeliveryMapper;
import com.buukle.agent.superagent.repository.AgentEventMapper;
import com.buukle.agent.superagent.spi.ImConversationRunPort;
import com.buukle.agent.superagent.spi.ImConversationRunSnapshot;
import com.buukle.agent.superagent.spi.SessionStopPort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Resolves and cancels every active execution owned by an IM conversation thread:
 * Router / Group-Router / fork session runs, local device tasks and queued deliveries/events.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ImConversationRunControlService implements ImConversationRunPort {

    private static final String STOP_REMARK = "cancelled by user";

    private final SessionSpi sessionSpi;
    private final RunSpi runSpi;
    private final SessionStopPort sessionStopPort;
    private final DeviceTaskPort deviceTaskPort;
    private final AgentEventDeliveryMapper deliveryMapper;
    private final AgentEventMapper eventMapper;

    @Override
    public ImConversationRunSnapshot activeRun(Long threadId) {
        if (threadId == null) {
            return ImConversationRunSnapshot.inactive();
        }
        List<Long> sessionIds = sessionSpi.listSessionIdsByThread(threadId);
        for (Long sessionId : sessionIds) {
            RunVO run = safeActiveRun(sessionId);
            if (run != null) {
                return new ImConversationRunSnapshot(sessionId, run.getId(), null, null);
            }
        }
        Long taskId = safeActiveTask(threadId);
        if (taskId != null) {
            return new ImConversationRunSnapshot(null, null, null, taskId);
        }
        return ImConversationRunSnapshot.inactive();
    }

    @Override
    public void stopActiveRuns(Long threadId) {
        if (threadId == null) {
            return;
        }
        for (Long sessionId : sessionSpi.listSessionIdsByThread(threadId)) {
            if (safeActiveRun(sessionId) == null) {
                continue;
            }
            try {
                sessionStopPort.stopSession(sessionId);
            } catch (Exception e) {
                log.warn("Conversation run stop failed: thread={}, session={}, error={}",
                        threadId, sessionId, e.getMessage());
            }
        }
        try {
            deviceTaskPort.cancelActiveByThread(threadId);
        } catch (Exception e) {
            log.warn("Conversation device task cancel failed: thread={}, error={}",
                    threadId, e.getMessage());
        }
        try {
            deliveryMapper.cancelPendingByThread(threadId, STOP_REMARK);
            eventMapper.ignorePendingByThread(threadId, STOP_REMARK);
        } catch (Exception e) {
            log.warn("Conversation pending queue cleanup failed: thread={}, error={}",
                    threadId, e.getMessage());
        }
    }

    private RunVO safeActiveRun(Long sessionId) {
        if (sessionId == null) {
            return null;
        }
        try {
            return runSpi.findActiveRun(sessionId);
        } catch (Exception e) {
            log.debug("Active run lookup failed: session={}, error={}", sessionId, e.getMessage());
            return null;
        }
    }

    private Long safeActiveTask(Long threadId) {
        try {
            return deviceTaskPort.findActiveByThread(threadId).orElse(null);
        } catch (Exception e) {
            log.debug("Active device task lookup failed: thread={}, error={}", threadId, e.getMessage());
            return null;
        }
    }
}
