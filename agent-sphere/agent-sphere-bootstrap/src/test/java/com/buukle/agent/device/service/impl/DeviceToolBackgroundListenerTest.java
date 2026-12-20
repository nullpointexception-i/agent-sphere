package com.buukle.agent.device.service.impl;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.device.domain.AgentDeviceToolRun;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceToolRunService;
import com.buukle.agent.device.service.event.DeviceConnectionStreamEvent;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobChannel;
import com.buukle.agent.instance.dtvo.event.BackgroundJobDetachedEvent;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DeviceToolBackgroundListenerTest {

    @Mock
    DeviceToolRunService runService;
    @Mock
    DeviceConnectionStreamService streamService;

    @Test
    void pushesLocalToolBackgroundForLocalDeviceJob() {
        DeviceToolBackgroundListener listener = new DeviceToolBackgroundListener(runService, streamService);
        AgentDeviceToolRun run = new AgentDeviceToolRun();
        run.setId(42L);
        when(runService.findByRunAndCallId(2L, "call-1")).thenReturn(run);

        listener.onDetached(new BackgroundJobDetachedEvent(
                "job-1", 1L, 2L, "call-1", "shell", 82L,
                BackgroundJobChannel.LOCAL_DEVICE.name()));

        ArgumentCaptor<DeviceConnectionStreamEvent> event = ArgumentCaptor.forClass(DeviceConnectionStreamEvent.class);
        verify(streamService).publish(eq(82L), event.capture());
        assertEquals(LocalToolConstants.EVENT_BACKGROUND, event.getValue().getType());
    }

    @Test
    void ignoresChromeAndUnboundEventsAndMissingRuns() {
        DeviceToolBackgroundListener listener = new DeviceToolBackgroundListener(runService, streamService);
        listener.onDetached(null);
        listener.onDetached(new BackgroundJobDetachedEvent(
                "job-1", 1L, 2L, "call-1", "shell", null,
                BackgroundJobChannel.LOCAL_DEVICE.name()));
        listener.onDetached(new BackgroundJobDetachedEvent(
                "job-1", 1L, 2L, "call-1", "builtin_5", 82L,
                BackgroundJobChannel.CHROME.name()));
        when(runService.findByRunAndCallId(2L, "call-1")).thenReturn(null);
        listener.onDetached(new BackgroundJobDetachedEvent(
                "job-1", 1L, 2L, "call-1", "shell", 82L,
                BackgroundJobChannel.LOCAL_DEVICE.name()));

        verify(streamService, never()).publish(any(), any());
    }
}
