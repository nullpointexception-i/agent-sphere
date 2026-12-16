package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.runtime.orchestration.service.ChatRuntimeService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WaitResumeDispatcherTest {

    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    RunSuspensionSpi runSuspensionSpi;
    @Mock
    ChatRuntimeService chatRuntimeService;

    private WaitResumeDispatcher dispatcher() {
        return new WaitResumeDispatcher(pendingWaitSpi, runSuspensionSpi, chatRuntimeService);
    }

    @Test
    void dispatchClaimsParkedSuspensionAndAppliesTriggerCondition() {
        PendingWaitVO wait = new PendingWaitVO();
        wait.setId(7L);
        wait.setSuspensionId(3L);
        RunSuspensionVO claimed = new RunSuspensionVO();
        claimed.setId(3L);
        claimed.setRunId(9L);
        claimed.setSessionId(1L);
        claimed.setTriggerWaitId(7L);
        claimed.setExecutionFence(2L);
        when(pendingWaitSpi.listReadyBySuspension(3L)).thenReturn(List.of(wait));
        when(runSuspensionSpi.claimForDispatch(org.mockito.ArgumentMatchers.eq(3L), anyString(), anyLong()))
                .thenReturn(claimed);
        when(pendingWaitSpi.getById(7L)).thenReturn(wait);

        assertTrue(dispatcher().dispatch(3L));

        verify(chatRuntimeService).applySuspensionResume(claimed, wait);
    }

    @Test
    void dispatchDoesNotClaimWhenRunIsNotParkedOrConditionNotReady() {
        when(pendingWaitSpi.listReadyBySuspension(3L)).thenReturn(List.of());

        assertFalse(dispatcher().dispatch(3L));

        verify(runSuspensionSpi, never()).claimForDispatch(anyLong(), anyString(), anyLong());
    }

    @Test
    void dispatch_rejectsNullIdAndIgnoresInvalidEvents() {
        WaitResumeDispatcher dispatcher = dispatcher();
        assertFalse(dispatcher.dispatch(null));
        dispatcher.onRunParked(null);
        dispatcher.onSuspensionReady(null);
        dispatcher.onRunParked(new com.buukle.agent.common.event.RunParkedEvent(1L, 2L, null));
        dispatcher.onSuspensionReady(new com.buukle.agent.common.event.SuspensionReadyEvent(null));
        when(pendingWaitSpi.listReadyBySuspension(31L)).thenReturn(null);
        when(pendingWaitSpi.listReadyBySuspension(32L)).thenReturn(List.of());
        assertFalse(dispatcher.dispatch(31L));
        assertFalse(dispatcher.dispatch(32L));
        dispatcher.onRunParked(new com.buukle.agent.common.event.RunParkedEvent(1L, 2L, 33L));
        dispatcher.onSuspensionReady(new com.buukle.agent.common.event.SuspensionReadyEvent(34L));
        verify(pendingWaitSpi).listReadyBySuspension(33L);
        verify(pendingWaitSpi).listReadyBySuspension(34L);
        verify(runSuspensionSpi, never()).claimForDispatch(anyLong(), anyString(), anyLong());
    }

    @Test
    void dispatch_returnsFalseWhenClaimReturnsNullOrReadyListThrows() {
        PendingWaitVO wait = new PendingWaitVO();
        wait.setId(7L);
        wait.setSuspensionId(3L);
        when(pendingWaitSpi.listReadyBySuspension(3L)).thenReturn(List.of(wait));
        when(runSuspensionSpi.claimForDispatch(org.mockito.ArgumentMatchers.eq(3L), anyString(), anyLong()))
                .thenReturn(null);
        assertFalse(dispatcher().dispatch(3L));

        when(pendingWaitSpi.listReadyBySuspension(4L)).thenThrow(new IllegalStateException("db down"));
        assertFalse(dispatcher().dispatch(4L));
    }

    @Test
    void dispatch_releasesClaimWhenTriggerUnreadableOrTriggerIdMissing() {
        PendingWaitVO wait = new PendingWaitVO();
        wait.setId(7L);
        wait.setSuspensionId(3L);
        RunSuspensionVO claimed = new RunSuspensionVO();
        claimed.setId(3L);
        claimed.setTriggerWaitId(7L);
        when(pendingWaitSpi.listReadyBySuspension(3L)).thenReturn(List.of(wait));
        when(runSuspensionSpi.claimForDispatch(org.mockito.ArgumentMatchers.eq(3L), anyString(), anyLong()))
                .thenReturn(claimed);
        when(pendingWaitSpi.getById(7L)).thenReturn(null);
        assertFalse(dispatcher().dispatch(3L));
        verify(runSuspensionSpi).releaseClaim(3L, "trigger condition unreadable");

        RunSuspensionVO noTrigger = new RunSuspensionVO();
        noTrigger.setId(4L);
        when(pendingWaitSpi.listReadyBySuspension(4L)).thenReturn(List.of(wait));
        when(runSuspensionSpi.claimForDispatch(org.mockito.ArgumentMatchers.eq(4L), anyString(), anyLong()))
                .thenReturn(noTrigger);
        assertFalse(dispatcher().dispatch(4L));
        verify(runSuspensionSpi).releaseClaim(4L, "trigger condition unreadable");
    }

    @Test
    void dispatchReleasesClaimWhenApplyFails() {
        PendingWaitVO wait = new PendingWaitVO();
        wait.setId(7L);
        wait.setSuspensionId(3L);
        RunSuspensionVO claimed = new RunSuspensionVO();
        claimed.setId(3L);
        claimed.setTriggerWaitId(7L);
        when(pendingWaitSpi.listReadyBySuspension(3L)).thenReturn(List.of(wait));
        when(runSuspensionSpi.claimForDispatch(org.mockito.ArgumentMatchers.eq(3L), anyString(), anyLong()))
                .thenReturn(claimed);
        when(pendingWaitSpi.getById(7L)).thenReturn(wait);
        doThrow(new IllegalStateException("boom"))
                .when(chatRuntimeService).applySuspensionResume(claimed, wait);

        assertFalse(dispatcher().dispatch(3L));

        verify(runSuspensionSpi).releaseClaim(3L, "boom");
    }
}
