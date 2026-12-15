package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecutionRequest;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.impl.DeviceToolExecutionServiceImpl;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LocalToolExecutionServiceTest {

    @Mock
    private com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCatalogSpi catalogSpi;
    @Mock
    private DeviceToolRunService runService;
    @Mock
    private AgentDeviceConnectionMapper runtimeMapper;
    @Mock
    private DeviceConnectionStreamService streamService;
    @Mock
    private BackgroundJobSpi backgroundJobSpi;

    @Test
    void executeDispatchesBackgroundJobAndReturnsRunningAck() {
        when(catalogSpi.getTool(7L)).thenReturn(tool());
        when(runtimeMapper.selectById(82L)).thenReturn(runtime(LocalDateTime.now()));
        AgentDeviceToolRun run = new AgentDeviceToolRun();
        run.setId(42L);
        when(runService.create(any(), any(), any(), any(), any(), any(), any())).thenReturn(run);
        when(backgroundJobSpi.start(any())).thenAnswer(inv -> {
            BackgroundJobStartCommand cmd = inv.getArgument(0);
            BackgroundJobVO job = new BackgroundJobVO();
            job.setJobId(cmd.getJobId());
            return job;
        });

        String result = service().execute(request());

        assertTrue(result.contains("\"status\":\"RUNNING\""), result);
        ArgumentCaptor<BackgroundJobStartCommand> start = ArgumentCaptor.forClass(BackgroundJobStartCommand.class);
        verify(backgroundJobSpi).start(start.capture());
        assertEquals("LOCAL_DEVICE", start.getValue().getChannel());
        assertTrue(result.contains("\"jobId\":\"" + start.getValue().getJobId() + "\""), result);
        verify(streamService).publish(any(), any());
    }

    @Test
    void executeFailsFastWhenRuntimeIsOffline() {
        when(runtimeMapper.selectById(82L)).thenReturn(runtime(LocalDateTime.now().minusMinutes(5)));

        String result = service().execute(request());

        assertTrue(result.contains("device_connection_offline"));
        verify(streamService, never()).publish(any(), any());
        verify(backgroundJobSpi, never()).start(any());
    }

    private DeviceToolExecutionServiceImpl service() {
        return new DeviceToolExecutionServiceImpl(catalogSpi, runService, runtimeMapper, streamService, backgroundJobSpi);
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
        tool.setDisplayName("Shell");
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
}
