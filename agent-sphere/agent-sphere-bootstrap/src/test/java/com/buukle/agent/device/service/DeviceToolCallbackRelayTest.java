package com.buukle.agent.device.service;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.device.service.impl.DeviceToolResultFormatter;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RedissonClient;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DeviceToolCallbackRelayTest {

    @Mock
    RedissonClient eventBusClient;
    @Mock
    DeviceToolRunService runService;
    @Mock
    BackgroundJobSpi backgroundJobSpi;
    @Mock
    DeviceToolResultFormatter resultFormatter;

    DeviceToolCallbackRelay relay;

    @BeforeEach
    void setUp() {
        relay = new DeviceToolCallbackRelay(eventBusClient, runService, backgroundJobSpi, resultFormatter);
    }

    private LocalToolCallbackDTO callback(String status) {
        LocalToolCallbackDTO dto = new LocalToolCallbackDTO();
        dto.setCommandId("job-1");
        dto.setRunId(42L);
        dto.setStatus(status);
        return dto;
    }

    private BackgroundJobVO job(String deliveryMode, String status) {
        BackgroundJobVO vo = new BackgroundJobVO();
        vo.setJobId("job-1");
        vo.setDeliveryMode(deliveryMode);
        vo.setStatus(status);
        return vo;
    }

    @Test
    void runningCallbackWithJobIdPromotesSyncJobWithoutSettling() {
        when(backgroundJobSpi.get("job-1"))
                .thenReturn(job(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name()));
        LocalToolCallbackDTO dto = callback(LocalToolConstants.STATUS_RUNNING);
        dto.setJobId("job-1");

        relay.handleCallback(dto);

        verify(runService).applyCallback(dto);
        verify(backgroundJobSpi).promoteToBackground("job-1");
        verify(backgroundJobSpi, never()).settle(any());
    }

    @Test
    void runningCallbackWithJobIdIgnoresAlreadyBackgroundJob() {
        when(backgroundJobSpi.get("job-1"))
                .thenReturn(job(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name()));
        LocalToolCallbackDTO dto = callback(LocalToolConstants.STATUS_RUNNING);
        dto.setJobId("job-1");

        relay.handleCallback(dto);

        verify(backgroundJobSpi, never()).promoteToBackground(any());
        verify(backgroundJobSpi, never()).settle(any());
    }

    @Test
    void terminalCallbackSettlesBackgroundJob() {
        when(backgroundJobSpi.get("job-1"))
                .thenReturn(job(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name()));
        when(resultFormatter.render(any())).thenReturn("{\"exitCode\":0}");
        LocalToolCallbackDTO dto = callback(LocalToolConstants.STATUS_SUCCEEDED);
        dto.setSummary("done");

        relay.handleCallback(dto);

        ArgumentCaptor<BackgroundJobResult> result = ArgumentCaptor.forClass(BackgroundJobResult.class);
        verify(backgroundJobSpi).settle(result.capture());
        assertEquals(BackgroundJobStatus.SUCCEEDED.name(), result.getValue().getStatus());
        assertEquals("done", result.getValue().getResultSummary());
    }
}
