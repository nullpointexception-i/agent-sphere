package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.device.spi.DeviceTaskPort;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.superagent.repository.AgentEventDeliveryMapper;
import com.buukle.agent.superagent.repository.AgentEventMapper;
import com.buukle.agent.superagent.spi.ImConversationRunSnapshot;
import com.buukle.agent.superagent.spi.SessionStopPort;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ImConversationRunControlServiceTest {

    private static final Long THREAD_ID = 15L;

    @Mock
    SessionSpi sessionSpi;
    @Mock
    RunSpi runSpi;
    @Mock
    SessionStopPort sessionStopPort;
    @Mock
    DeviceTaskPort deviceTaskPort;
    @Mock
    AgentEventDeliveryMapper deliveryMapper;
    @Mock
    AgentEventMapper eventMapper;

    private ImConversationRunControlService service() {
        return new ImConversationRunControlService(sessionSpi, runSpi, sessionStopPort,
                deviceTaskPort, deliveryMapper, eventMapper);
    }

    @Test
    void activeRunReturnsInactiveForNullThread() {
        ImConversationRunSnapshot snapshot = service().activeRun(null);

        assertFalse(snapshot.active());
        verify(runSpi, never()).findActiveRun(anyLong());
    }

    @Test
    void activeRunReturnsFirstActiveSessionRun() {
        when(sessionSpi.listSessionIdsByThread(THREAD_ID)).thenReturn(List.of(5L, 6L));
        when(runSpi.findActiveRun(5L)).thenReturn(null);
        RunVO run = new RunVO();
        run.setId(7L);
        when(runSpi.findActiveRun(6L)).thenReturn(run);

        ImConversationRunSnapshot snapshot = service().activeRun(THREAD_ID);

        assertTrue(snapshot.active());
        assertEquals(6L, snapshot.sessionId());
        assertEquals(7L, snapshot.runId());
        verify(deviceTaskPort, never()).findActiveByThread(anyLong());
    }

    @Test
    void activeRunFallsBackToActiveDeviceTask() {
        when(sessionSpi.listSessionIdsByThread(THREAD_ID)).thenReturn(List.of(5L));
        when(runSpi.findActiveRun(5L)).thenReturn(null);
        when(deviceTaskPort.findActiveByThread(THREAD_ID)).thenReturn(Optional.of(31L));

        ImConversationRunSnapshot snapshot = service().activeRun(THREAD_ID);

        assertTrue(snapshot.active());
        assertEquals(31L, snapshot.taskId());
    }

    @Test
    void activeRunSwallowsLookupErrors() {
        when(sessionSpi.listSessionIdsByThread(THREAD_ID)).thenReturn(List.of(5L));
        when(runSpi.findActiveRun(5L)).thenThrow(new IllegalStateException("boom"));
        when(deviceTaskPort.findActiveByThread(THREAD_ID)).thenThrow(new IllegalStateException("down"));

        ImConversationRunSnapshot snapshot = service().activeRun(THREAD_ID);

        assertFalse(snapshot.active());
    }

    @Test
    void stopActiveRunsStopsSessionsTasksAndPendingQueues() {
        when(sessionSpi.listSessionIdsByThread(THREAD_ID)).thenReturn(List.of(5L, 6L));
        RunVO run = new RunVO();
        run.setId(7L);
        when(runSpi.findActiveRun(5L)).thenReturn(run);
        when(runSpi.findActiveRun(6L)).thenReturn(null);

        service().stopActiveRuns(THREAD_ID);

        verify(sessionStopPort).stopSession(5L);
        verify(sessionStopPort, never()).stopSession(6L);
        verify(deviceTaskPort).cancelActiveByThread(THREAD_ID);
        verify(deliveryMapper).cancelPendingByThread(THREAD_ID, "cancelled by user");
        verify(eventMapper).ignorePendingByThread(THREAD_ID, "cancelled by user");
    }

    @Test
    void stopActiveRunsIsNoopForNullThread() {
        service().stopActiveRuns(null);

        verify(sessionSpi, never()).listSessionIdsByThread(any());
        verify(deviceTaskPort, never()).cancelActiveByThread(anyLong());
    }

    @Test
    void stopActiveRunsSwallowsSubsystemErrors() {
        when(sessionSpi.listSessionIdsByThread(THREAD_ID)).thenReturn(List.of(5L));
        RunVO run = new RunVO();
        run.setId(7L);
        when(runSpi.findActiveRun(5L)).thenReturn(run);
        doThrow(new IllegalStateException("stop failed")).when(sessionStopPort).stopSession(5L);
        doThrow(new IllegalStateException("cancel failed")).when(deviceTaskPort)
                .cancelActiveByThread(THREAD_ID);
        when(deliveryMapper.cancelPendingByThread(anyLong(), anyString()))
                .thenThrow(new IllegalStateException("db failed"));

        service().stopActiveRuns(THREAD_ID);

        verify(deliveryMapper).cancelPendingByThread(THREAD_ID, "cancelled by user");
    }
}
