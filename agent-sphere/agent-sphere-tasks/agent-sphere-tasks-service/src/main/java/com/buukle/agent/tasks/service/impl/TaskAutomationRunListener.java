package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.EnumSet;
import java.util.Set;

/** Finalizes automation trigger logs as soon as the triggered run reaches a terminal state. */
@Slf4j
@Component
@RequiredArgsConstructor
public class TaskAutomationRunListener {

    private static final Set<RunStatus> TERMINAL = EnumSet.of(
            RunStatus.COMPLETED, RunStatus.FAILED, RunStatus.CANCELLED);

    private final TaskAutomationTriggerHandler triggerHandler;

    @EventListener
    public void onRuntimeEvent(RuntimeEventVO event) {
        if (event == null || !(event.getEventType() instanceof RunStatus status)) {
            return;
        }
        if (!TERMINAL.contains(status)) {
            return;
        }
        RuntimeEventDataVO data = event.getData();
        if (data == null || data.getRunId() == null || data.getSubAgentRunId() != null) {
            return;
        }
        try {
            triggerHandler.onRunTerminal(data.getRunId(), status);
        } catch (Exception e) {
            log.warn("Automation run terminal update failed: runId={}, error={}",
                    data.getRunId(), e.getMessage());
        }
    }
}
