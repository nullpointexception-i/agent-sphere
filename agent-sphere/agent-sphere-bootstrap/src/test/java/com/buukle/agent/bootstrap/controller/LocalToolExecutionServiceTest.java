package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.localtool.LocalToolCallbackDTO;
import com.buukle.agent.common.localtool.LocalToolConstants;
import com.buukle.agent.common.localtool.LocalToolExecutionRequest;
import com.buukle.agent.common.localtool.LocalToolPendingStore;
import com.buukle.agent.common.localtool.LocalToolVO;
import com.buukle.agent.superagent.domain.AgentLocalRuntime;
import com.buukle.agent.superagent.domain.AgentLocalToolRun;
import com.buukle.agent.superagent.dtvo.enums.LocalRuntimeStatus;
import com.buukle.agent.superagent.repository.AgentLocalRuntimeMapper;
import com.buukle.agent.superagent.service.LocalRuntimeStreamService;
import com.buukle.agent.superagent.service.LocalToolRunService;
import com.buukle.agent.superagent.service.event.LocalRuntimeStreamEvent;
import com.buukle.agent.superagent.service.impl.LocalToolExecutionServiceImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LocalToolExecutionServiceTest {

    @Mock
    private com.buukle.agent.common.localtool.LocalToolCatalogSpi catalogSpi;
    @Mock
    private LocalToolRunService runService;
    @Mock
    private AgentLocalRuntimeMapper runtimeMapper;
    @Mock
    private LocalRuntimeStreamService streamService;

    @Test
    void executeRoutesToDesktopAndReturnsCallbackResult() {
        when(catalogSpi.getTool(7L)).thenReturn(tool());
        when(runtimeMapper.selectById(82L)).thenReturn(runtime(LocalDateTime.now()));
        AgentLocalToolRun run = new AgentLocalToolRun();
        run.setId(42L);
        when(runService.create(any(), any(), any(), any(), any(), any())).thenReturn(run);
        doAnswer(invocation -> {
            LocalRuntimeStreamEvent event = invocation.getArgument(1);
            LocalToolCallDTOHolder holder = new LocalToolCallDTOHolder(event);
            LocalToolCallbackDTO callback = new LocalToolCallbackDTO();
            callback.setCommandId(holder.commandId);
            callback.setRunId(42L);
            callback.setStatus(LocalToolConstants.STATUS_SUCCEEDED);
            callback.setResultJson("{\"ok\":true}");
            LocalToolPendingStore.complete(holder.commandId, callback);
            return null;
        }).when(streamService).publish(any(), any());

        String result = service().execute(request());

        assertTrue(result.contains("\"ok\":true"));
        verify(runService).applyCallback(any());
    }

    @Test
    void executeFailsFastWhenRuntimeIsOffline() {
        when(catalogSpi.getTool(7L)).thenReturn(tool());
        when(runtimeMapper.selectById(82L)).thenReturn(runtime(LocalDateTime.now().minusMinutes(5)));

        String result = service().execute(request());

        assertTrue(result.contains("local_runtime_offline"));
        verify(streamService, never()).publish(any(), any());
    }

    private LocalToolExecutionServiceImpl service() {
        return new LocalToolExecutionServiceImpl(catalogSpi, runService, runtimeMapper, streamService);
    }

    private static LocalToolExecutionRequest request() {
        return LocalToolExecutionRequest.builder()
                .sessionId(1L)
                .runId(2L)
                .callId("call-1")
                .toolId(7L)
                .runtimeId(82L)
                .toolName("shell")
                .argumentsJson("{\"argv\":[\"python\",\"-V\"]}")
                .runMode("DEFAULT")
                .build();
    }

    private static LocalToolVO tool() {
        LocalToolVO tool = new LocalToolVO();
        tool.setId(7L);
        tool.setRuntimeId(82L);
        tool.setName("shell");
        tool.setVersion("1.0.0");
        tool.setRisk(LocalToolConstants.RISK_CRITICAL);
        tool.setEnabled(true);
        tool.setMaxTimeoutSec(5);
        return tool;
    }

    private static AgentLocalRuntime runtime(LocalDateTime lastSeen) {
        AgentLocalRuntime runtime = new AgentLocalRuntime();
        runtime.setId(82L);
        runtime.setStatus(LocalRuntimeStatus.ACTIVE);
        runtime.setLastSeenAt(lastSeen);
        return runtime;
    }

    /** Extracts the commandId without importing the DTO in the test signature. */
    private static final class LocalToolCallDTOHolder {
        private final String commandId;

        private LocalToolCallDTOHolder(LocalRuntimeStreamEvent event) {
            this.commandId = ((com.buukle.agent.common.localtool.LocalToolCallDTO) event.getPayload())
                    .getCommandId();
        }
    }
}
