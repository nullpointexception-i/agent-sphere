package com.buukle.agent.tasks.service.impl;

import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.tasks.service.AgentTaskService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.EnumSet;
import java.util.Set;

/**
 * Wakes the task poller as soon as a run reaches a terminal state.
 *
 * <p>The periodic sweep remains the fallback: this listener only saves the polling latency for
 * tasks whose run just finished.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AgentTaskRunWakeListener {

    private static final Set<RunStatus> TERMINAL = EnumSet.of(
            RunStatus.COMPLETED, RunStatus.FAILED, RunStatus.CANCELLED);

    private final AgentTaskService agentTaskService;

    @EventListener
    public void onRuntimeEvent(RuntimeEventVO event) {
        if (event == null || !(event.getEventType() instanceof RunStatus status)) {
            return;
        }
        if (!TERMINAL.contains(status)) {
            return;
        }
        RuntimeEventDataVO data = event.getData();
        if (data == null || data.getRunId() == null) {
            return;
        }
        // Sub-agent runs are not bound to agent_task; skip them without a DB query.
        if (data.getSubAgentRunId() != null) {
            return;
        }
        agentTaskService.wakeByRun(data.getRunId());
    }
}
