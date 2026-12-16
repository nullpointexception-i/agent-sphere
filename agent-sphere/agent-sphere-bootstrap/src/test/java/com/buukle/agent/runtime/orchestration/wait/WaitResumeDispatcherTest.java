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
