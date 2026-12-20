package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecutionRequest;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolVO;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.device.domain.AgentDeviceConnection;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionStatus;
import com.buukle.agent.device.repository.AgentDeviceConnectionMapper;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.impl.DeviceToolExecutionServiceImpl;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;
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
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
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

    private void stubDispatch() {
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
    }

    private static SyncWaitOutcome terminal(BackgroundJobVO job) {
        return new SyncWaitOutcome.Terminal(job);
    }

    @Test
    void executeSyncToolWaitsAndReturnsSettledResult() {
        stubDispatch();
        BackgroundJobVO settled = new BackgroundJobVO();
        settled.setStatus(BackgroundJobStatus.SUCCEEDED.name());
        settled.setResultJson("{\"status\":\"SUCCEEDED\",\"summary\":\"ok\"}");
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong())).thenReturn(terminal(settled));

        String result = service().execute(request());

        assertTrue(result.contains("\"summary\":\"ok\""), result);
        ArgumentCaptor<BackgroundJobStartCommand> start = ArgumentCaptor.forClass(BackgroundJobStartCommand.class);
        verify(backgroundJobSpi).start(start.capture());
        assertEquals("LOCAL_DEVICE", start.getValue().getChannel());
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_SYNC, start.getValue().getDeliveryMode());
        verify(streamService).publish(any(), any());
    }

    @Test
    void executeDetachedSyncToolReturnsRunningReceiptWithoutCancel() {
        stubDispatch();
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.Detached(null));

        String result = service().execute(request());

        assertTrue(result.contains("\"status\":\"RUNNING\""), result);
        assertTrue(result.contains(BackgroundJobConstants.DETACHED_RECEIPT_MESSAGE), result);
        ArgumentCaptor<BackgroundJobStartCommand> start = ArgumentCaptor.forClass(BackgroundJobStartCommand.class);
        verify(backgroundJobSpi).start(start.capture());
        assertTrue(result.contains("\"jobId\":\"" + start.getValue().getJobId() + "\""), result);
        verify(backgroundJobSpi, never()).cancel(anyString(), anyString());
    }

    @Test
    void executeAsyncToolReturnsRunningReceiptWithoutWaiting() {
        LocalToolVO asyncTool = tool();
        asyncTool.setAsync(true);
        when(catalogSpi.getTool(7L)).thenReturn(asyncTool);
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
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, start.getValue().getDeliveryMode());
        assertTrue(result.contains("\"jobId\":\"" + start.getValue().getJobId() + "\""), result);
        verify(backgroundJobSpi, never()).awaitSyncOutcome(anyString(), anyLong());
        verify(streamService).publish(any(), any());
    }

    @Test
    void executeAsyncShellBackgroundKeepsLongBackgroundTimeout() {
        LocalToolVO asyncTool = tool();
        asyncTool.setAsync(true);
        asyncTool.setMaxTimeoutSec(LocalToolConstants.MAX_BACKGROUND_TIMEOUT_SECONDS);
        when(catalogSpi.getTool(7L)).thenReturn(asyncTool);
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

        service().execute(request());

        ArgumentCaptor<BackgroundJobStartCommand> start = ArgumentCaptor.forClass(BackgroundJobStartCommand.class);
        verify(backgroundJobSpi).start(start.capture());
        assertEquals((long) LocalToolConstants.MAX_BACKGROUND_TIMEOUT_SECONDS,
                start.getValue().getTimeoutSeconds());
    }

    @Test
    void executeSyncTimeoutReturnsToolTimeoutWithoutCancel() {
        stubDispatch();
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong()))
                .thenReturn(new SyncWaitOutcome.TimedOut(null));

        String result = service().execute(request());

        assertTrue(result.contains(BackgroundJobConstants.TOOL_TIMEOUT_CODE), result);
        verify(backgroundJobSpi, never()).cancel(anyString(), anyString());
    }

    @Test
    void executeSyncSettledFailureUsesJobErrorPayloadAndSummaryFallback() {
        stubDispatch();
        BackgroundJobVO failed = new BackgroundJobVO();
        failed.setStatus(BackgroundJobStatus.FAILED.name());
        failed.setResultJson("{\"status\":\"FAILED\",\"error\":\"bad\"}");
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong())).thenReturn(terminal(failed));
        assertTrue(service().execute(request()).contains("\"bad\""));

        BackgroundJobVO cancelled = new BackgroundJobVO();
        cancelled.setStatus(BackgroundJobStatus.CANCELLED.name());
        cancelled.setResultSummary("stopped");
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong())).thenReturn(terminal(cancelled));
        assertTrue(service().execute(request()).contains(BackgroundJobConstants.TOOL_CANCELLED_CODE));

        BackgroundJobVO interrupted = new BackgroundJobVO();
        interrupted.setStatus(BackgroundJobStatus.INTERRUPTED.name());
        interrupted.setErrorCode("SERVICE_RESTARTED");
        interrupted.setErrorMessage("restarted");
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong())).thenReturn(terminal(interrupted));
        String interruptedResult = service().execute(request());
        assertTrue(interruptedResult.contains("SERVICE_RESTARTED"), interruptedResult);
        assertTrue(interruptedResult.contains("restarted"), interruptedResult);

        BackgroundJobVO failedNoCode = new BackgroundJobVO();
        failedNoCode.setStatus(BackgroundJobStatus.FAILED.name());
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong())).thenReturn(terminal(failedNoCode));
        assertTrue(service().execute(request()).contains(BackgroundJobConstants.UNKNOWN_ERROR));
    }

    @Test
    void executeSyncSettledSuccessWithoutResultReturnsEmptySuccess() {
        stubDispatch();
        BackgroundJobVO succeeded = new BackgroundJobVO();
        succeeded.setStatus(BackgroundJobStatus.SUCCEEDED.name());
        when(backgroundJobSpi.awaitSyncOutcome(anyString(), anyLong())).thenReturn(terminal(succeeded));
        assertTrue(service().execute(request()).contains("\"status\":\"SUCCEEDED\""));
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
