package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.common.context.TenantScopeHolder;

import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantUtil;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PendingWaitWakeSchedulerTest {

    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    WaitResumeDispatcher waitResumeDispatcher;

    PendingWaitWakeScheduler scheduler;

    @BeforeEach
    void setUp() {
        scheduler = new PendingWaitWakeScheduler(pendingWaitSpi);
        ReflectionTestUtils.setField(scheduler, "waitResumeDispatcher", waitResumeDispatcher);
    }

    @AfterEach
    void tearDown() {
        TenantUtil.stop();
        TenantScopeHolder.clear();
        AuthContext.clear();
    }

    private static PendingWaitVO condition(long id, long runId, Long suspensionId) {
        PendingWaitVO vo = new PendingWaitVO(id, 1L, runId, "call-1", 1000,
                LocalDateTime.now(), WaitConstants.WAITING_STATUS, 0);
        vo.setKind(WaitConstants.KIND_WAIT);
        vo.setSuspensionId(suspensionId);
        return vo;
    }

    @Test
    void wake_clearsInheritedTenantAndDispatchesReadySuspension() {
        TenantUtil.start("leaked-user");
        PendingWaitVO vo = condition(1L, 7L, 55L);
        AtomicReference<String> tenantSeenByRead = new AtomicReference<>("not-called");
        when(pendingWaitSpi.getById(1L)).thenAnswer(inv -> {
            tenantSeenByRead.set(TenantUtil.get());
            return vo;
        });
        when(pendingWaitSpi.triggerReady(eq(1L), eq(WaitConstants.OUTCOME_ELAPSED), any()))
                .thenReturn(true);

        scheduler.triggerNow(1L);

        verify(waitResumeDispatcher, org.mockito.Mockito.timeout(2000)).dispatch(55L);
        org.junit.jupiter.api.Assertions.assertNull(tenantSeenByRead.get(),
                "wake thread must not inherit a tenant context");
    }

    @Test
    void wake_doesNotDispatchWhenConditionIsNotReady() {
        PendingWaitVO vo = condition(2L, 7L, 56L);
        when(pendingWaitSpi.getById(2L)).thenReturn(vo);
        when(pendingWaitSpi.triggerReady(eq(2L), anyString(), any())).thenReturn(false);

        assertFalse(scheduler.wakeNow(2L));

        verify(waitResumeDispatcher, never()).dispatch(anyLong());
    }

    @Test
    void wake_ignoresLegacyRowWithoutSuspension() {
        PendingWaitVO vo = condition(3L, 7L, null);
        when(pendingWaitSpi.getById(3L)).thenReturn(vo);

        assertFalse(scheduler.wakeNow(3L));
        verify(pendingWaitSpi, never()).triggerReady(anyLong(), anyString(), any());
        verify(waitResumeDispatcher, never()).dispatch(anyLong());
    }

    @Test
    void wake_jobTimeoutUsesTimedOutOutcome() {
        PendingWaitVO vo = condition(4L, 7L, 58L);
        vo.setKind(WaitConstants.KIND_JOB);
        when(pendingWaitSpi.getById(4L)).thenReturn(vo);
        when(pendingWaitSpi.triggerReady(eq(4L), eq(WaitConstants.OUTCOME_TIMED_OUT), any()))
                .thenReturn(true);

        assertTrue(scheduler.wakeNow(4L));
        verify(waitResumeDispatcher).dispatch(58L);
    }

    @Test
    void wake_handlesNullProbeMissingDispatcherAndThrowable() {
        when(pendingWaitSpi.getById(5L)).thenReturn(null);
        assertFalse(scheduler.wakeNow(5L));

        PendingWaitVO vo = condition(6L, 7L, 59L);
        when(pendingWaitSpi.getById(6L)).thenReturn(vo);
        when(pendingWaitSpi.triggerReady(eq(6L), anyString(), any())).thenReturn(true);
        ReflectionTestUtils.setField(scheduler, "waitResumeDispatcher", null);
        assertTrue(scheduler.wakeNow(6L));

        when(pendingWaitSpi.getById(7L)).thenThrow(new IllegalStateException("read failed"));
        assertFalse(scheduler.wakeNow(7L));

        when(pendingWaitSpi.getById(8L)).thenThrow(new AssertionError("fatal"));
        org.junit.jupiter.api.Assertions.assertThrows(AssertionError.class, () -> scheduler.wakeNow(8L));
    }

    @Test
    void eventListener_schedulesAndReplacesExistingTimer() {
        scheduler.onPendingWaitCreated(new com.buukle.agent.instance.spi.PendingWaitCreatedEvent(
                9L, 1L, 7L, java.time.Instant.now().plusMillis(50)));
        scheduler.onPendingWaitCreated(new com.buukle.agent.instance.spi.PendingWaitCreatedEvent(
                9L, 1L, 7L, java.time.Instant.now().plusMillis(50)));
        scheduler.schedule(9L, 60_000L);
        scheduler.triggerNow(9L);
    }
}
