package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WaitingRunReconcilerTest {

    @Mock
    RunSpi runSpi;
    @Mock
    RunSuspensionSpi runSuspensionSpi;
    @Mock
    WaitResumeDispatcher waitResumeDispatcher;
    @Mock
    RedissonClient redissonClient;
    @Mock
    RLock lock;

    WaitingRunReconciler reconciler;

    @BeforeEach
    void setUp() {
        reconciler = new WaitingRunReconciler(runSpi, redissonClient);
        ReflectionTestUtils.setField(reconciler, "runSuspensionSpi", runSuspensionSpi);
        ReflectionTestUtils.setField(reconciler, "waitResumeDispatcher", waitResumeDispatcher);
    }

    @AfterEach
    void tearDown() {
        Thread.interrupted();
    }

    private void stubLock(boolean acquired) throws Exception {
        when(redissonClient.getLock("scheduler:wait-reconcile")).thenReturn(lock);
        when(lock.tryLock(anyLong(), anyLong(), any(TimeUnit.class))).thenReturn(acquired);
    }

    private static RunSuspensionVO susp(long id) {
        RunSuspensionVO vo = new RunSuspensionVO();
        vo.setId(id);
        return vo;
    }

    @Test
    void reconcile_returnsWhenLockBusy() throws Exception {
        stubLock(false);
        reconciler.reconcile();
        verify(runSpi, never()).finalizeStaleCancelling(any());
        verify(lock, never()).unlock();
    }

    @Test
    void reconcile_handlesInterruptedAndOuterAndInnerExceptions() throws Exception {
        when(redissonClient.getLock("scheduler:wait-reconcile")).thenReturn(lock);
        when(lock.tryLock(anyLong(), anyLong(), any(TimeUnit.class))).thenThrow(new InterruptedException());
        reconciler.reconcile();
        assertTrue(Thread.currentThread().isInterrupted());
        Thread.interrupted();

        when(lock.tryLock(anyLong(), anyLong(), any(TimeUnit.class))).thenReturn(true);
        when(runSuspensionSpi.listExpiredClaims(any(LocalDateTime.class), anyInt()))
                .thenThrow(new IllegalStateException("recover fail"));
        when(runSpi.finalizeStaleCancelling(any())).thenThrow(new IllegalStateException("finalize fail"));
        when(lock.isHeldByCurrentThread()).thenReturn(true);
        reconciler.reconcile();
        verify(lock).unlock();

        when(lock.tryLock(anyLong(), anyLong(), any(TimeUnit.class)))
                .thenThrow(new IllegalStateException("lock fail"));
        reconciler.reconcile();
    }

    @Test
    void reconcile_releasesExpiredAndDispatchesParked_andCoversUnlockFailure() throws Exception {
        stubLock(true);
        when(lock.isHeldByCurrentThread()).thenReturn(true);
        doThrow(new IllegalStateException("unlock")).when(lock).unlock();
        when(runSuspensionSpi.listExpiredClaims(any(LocalDateTime.class), anyInt()))
                .thenReturn(List.of(susp(1L)));
        when(runSuspensionSpi.listDispatchable(anyInt())).thenReturn(List.of(susp(2L)));
        when(runSpi.finalizeStaleCancelling(any())).thenReturn(1);

        reconciler.reconcile();

        verify(runSuspensionSpi).releaseClaim(1L, "dispatch lease expired");
        verify(waitResumeDispatcher).dispatch(2L);
    }

    @Test
    void reconcile_handlesMissingOptionalCollaboratorsAndNotHeldLock() throws Exception {
        ReflectionTestUtils.setField(reconciler, "runSuspensionSpi", null);
        ReflectionTestUtils.setField(reconciler, "waitResumeDispatcher", null);
        stubLock(true);
        when(lock.isHeldByCurrentThread()).thenReturn(false);

        reconciler.reconcile();

        verify(runSpi).finalizeStaleCancelling(any());
        verify(lock, never()).unlock();

        ReflectionTestUtils.setField(reconciler, "runSuspensionSpi", runSuspensionSpi);
        when(runSuspensionSpi.listExpiredClaims(any(LocalDateTime.class), anyInt())).thenReturn(List.of());
        reconciler.reconcile();
        verify(waitResumeDispatcher, never()).dispatch(3L);
    }
}
