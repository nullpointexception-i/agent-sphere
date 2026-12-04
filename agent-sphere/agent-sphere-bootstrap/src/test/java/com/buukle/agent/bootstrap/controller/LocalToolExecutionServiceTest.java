package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecutionRequest;
import com.buukle.agent.device.service.support.LocalToolPendingStore;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import com.buukle.agent.device.service.impl.DeviceToolExecutionServiceImpl;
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
class DeviceToolExecutionServiceTest {

    @Mock
    private com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi catalogSpi;
    @Mock
    private DeviceToolRunService runService;
    @Mock
    private AgentDeviceConnectionMapper runtimeMapper;
    @Mock
    private DeviceConnectionStreamService streamService;

    @Test
    void executeRoutesToDesktopAndReturnsCallbackResult() {
        when(catalogSpi.getTool(7L)).thenReturn(tool());
        when(runtimeMapper.selectById(82L)).thenReturn(runtime(LocalDateTime.now()));
        AgentDeviceToolRun run = new AgentDeviceToolRun();
        run.setId(42L);
        when(runService.create(any(), any(), any(), any(), any(), any(), any())).thenReturn(run);
        doAnswer(invocation -> {
            DeviceConnectionStreamEvent event = invocation.getArgument(1);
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

    private DeviceToolExecutionServiceImpl service() {
        return new DeviceToolExecutionServiceImpl(catalogSpi, runService, runtimeMapper, streamService);
    }

    private static LocalToolExecutionRequest request() {
        return LocalToolExecutionRequest.builder()
                .sessionId(1L)
                .runId(2L)
                .callId("call-1")
                .toolId(7L)
                .connectionId(82L)
                .toolName("shell")
                .argumentsJson("{\"argv\":[\"python\",\"-V\"]}")
                .runMode("DEFAULT")
                .build();
    }

    private static LocalToolVO tool() {
        LocalToolVO tool = new LocalToolVO();
        tool.setId(7L);
        tool.setConnectionId(82L);
        tool.setName("shell");
        tool.setVersion("1.0.0");
        tool.setRisk(LocalToolConstants.RISK_CRITICAL);
        tool.setEnabled(true);
        tool.setMaxTimeoutSec(5);
        return tool;
    }

    private static AgentDeviceConnection runtime(LocalDateTime lastSeen) {
        AgentDeviceConnection runtime = new AgentDeviceConnection();
        runtime.setId(82L);
        runtime.setStatus(DeviceConnectionStatus.ACTIVE);
        runtime.setLastSeenAt(lastSeen);
        return runtime;
    }

    /** Extracts the commandId without importing the DTO in the test signature. */
    private static final class LocalToolCallDTOHolder {
        private final String commandId;

        private LocalToolCallDTOHolder(DeviceConnectionStreamEvent event) {
            this.commandId = ((com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallDTO) event.getPayload())
                    .getCommandId();
        }
    }
}
