package com.buukle.agent.tasks.service;

import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.tasks.service.impl.AgentTaskRunWakeListener;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class AgentTaskRunWakeListenerTest {

    @Mock
    private AgentTaskService agentTaskService;

    @Test
    void wakesTaskWhenMainRunIsTerminal() {
        AgentTaskRunWakeListener listener = new AgentTaskRunWakeListener(agentTaskService);

        listener.onRuntimeEvent(event(RunStatus.COMPLETED, 123L, null));

        verify(agentTaskService).wakeByRun(123L);
    }

    @Test
    void ignoresRunningRun() {
        AgentTaskRunWakeListener listener = new AgentTaskRunWakeListener(agentTaskService);

        listener.onRuntimeEvent(event(RunStatus.RUNNING, 123L, null));

        verifyNoInteractions(agentTaskService);
    }

    @Test
    void ignoresSubAgentRun() {
        AgentTaskRunWakeListener listener = new AgentTaskRunWakeListener(agentTaskService);

        listener.onRuntimeEvent(event(RunStatus.COMPLETED, 123L, 456L));

        verifyNoInteractions(agentTaskService);
    }

    private static RuntimeEventVO event(RunStatus status, Long runId, Long subAgentRunId) {
        return new RuntimeEventVO(status, RuntimeEventDataVO.builder()
                .runId(runId)
                .subAgentRunId(subAgentRunId)
                .build());
    }
}
