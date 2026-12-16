package com.buukle.agent.runtime.orchestration.wait;

import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WaitWakeTaskTest {

    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    RedissonClient redissonClient;
    @Mock
    RLock lock;
    @Mock
    WaitResumeDispatcher waitResumeDispatcher;

    WaitWakeTask task;

    @BeforeEach
    void setUp() {
        task = new WaitWakeTask(pendingWaitSpi, redissonClient);
        ReflectionTestUtils.setField(task, "waitResumeDispatcher", waitResumeDispatcher);
    }

    @AfterEach
    void tearDown() {
        Thread.interrupted();
    }

    private void stubLock(boolean acquired) throws Exception {
        when(redissonClient.getLock("scheduler:pending-wait")).thenReturn(lock);
        when(lock.tryLock(anyLong(), anyLong(), any(TimeUnit.class))).thenReturn(acquired);
    }

    private static PendingWaitVO wait(long id, String kind, Long suspensionId) {
        PendingWaitVO w = new PendingWaitVO();
        w.setId(id);
        w.setKind(kind);
        w.setSuspensionId(suspensionId);
        return w;
    }

    @Test
    void sweep_returnsWhenLockBusy() throws Exception {
        stubLock(false);
        task.sweepDueWaits();
        verify(pendingWaitSpi, never()).listDue(any(), any(Integer.class));
        verify(lock, never()).unlock();
    }

    @Test
    void sweep_handlesInterruptedAndUnlockFailurePaths() throws Exception {
        when(redissonClient.getLock("scheduler:pending-wait")).thenReturn(lock);
        when(lock.tryLock(anyLong(), anyLong(), any(TimeUnit.class))).thenThrow(new InterruptedException());
        task.sweepDueWaits();
        assertTrue(Thread.currentThread().isInterrupted());
        Thread.interrupted();

        when(lock.tryLock(anyLong(), anyLong(), any(TimeUnit.class))).thenReturn(true);
        when(pendingWaitSpi.listDue(any(), any(Integer.class))).thenReturn(List.of());
        when(lock.isHeldByCurrentThread()).thenReturn(true);
        doThrow(new IllegalStateException("unlock")).when(lock).unlock();
        task.sweepDueWaits();

        org.mockito.Mockito.clearInvocations(lock);
        when(lock.isHeldByCurrentThread()).thenReturn(false);
        task.sweepDueWaits();
        verify(lock, never()).unlock();
    }

    @Test
    void sweep_processesDueConditionsAndSkipsLegacyRows() throws Exception {
        stubLock(true);
        when(lock.isHeldByCurrentThread()).thenReturn(true);
        PendingWaitVO legacy = wait(1L, WaitConstants.KIND_WAIT, null);
        PendingWaitVO job = wait(2L, WaitConstants.KIND_JOB, 10L);
        PendingWaitVO time = wait(3L, WaitConstants.KIND_WAIT, 11L);
        PendingWaitVO failed = wait(4L, WaitConstants.KIND_WAIT, 12L);
        PendingWaitVO boom = wait(5L, WaitConstants.KIND_WAIT, 13L);
        when(pendingWaitSpi.listDue(any(), eq(100))).thenReturn(List.of(legacy, job, time, failed, boom));
        when(pendingWaitSpi.triggerReady(2L, WaitConstants.OUTCOME_TIMED_OUT, null)).thenReturn(true);
        when(pendingWaitSpi.triggerReady(3L, WaitConstants.OUTCOME_ELAPSED, null)).thenReturn(true);
        when(pendingWaitSpi.triggerReady(4L, WaitConstants.OUTCOME_ELAPSED, null)).thenReturn(false);
        when(pendingWaitSpi.triggerReady(5L, WaitConstants.OUTCOME_ELAPSED, null))
                .thenThrow(new IllegalStateException("boom"));

        task.sweepDueWaits();

        verify(waitResumeDispatcher).dispatch(10L);
        verify(waitResumeDispatcher).dispatch(11L);
        verify(waitResumeDispatcher, never()).dispatch(12L);
        verify(waitResumeDispatcher, never()).dispatch(13L);
        verify(lock).unlock();
    }

    @Test
    void sweep_catchesOuterException() throws Exception {
        stubLock(true);
        when(lock.isHeldByCurrentThread()).thenReturn(false);
        when(pendingWaitSpi.listDue(any(), any(Integer.class))).thenThrow(new IllegalStateException("list fail"));
        task.sweepDueWaits();
    }

    @Test
    void sweep_withoutDispatcherStillMarksReady() throws Exception {
        ReflectionTestUtils.setField(task, "waitResumeDispatcher", null);
        stubLock(true);
        when(lock.isHeldByCurrentThread()).thenReturn(false);
        when(pendingWaitSpi.listDue(any(), any(Integer.class)))
                .thenReturn(List.of(wait(3L, WaitConstants.KIND_WAIT, 11L)));
        when(pendingWaitSpi.triggerReady(3L, WaitConstants.OUTCOME_ELAPSED, null)).thenReturn(true);

        task.sweepDueWaits();

        verify(pendingWaitSpi).triggerReady(3L, WaitConstants.OUTCOME_ELAPSED, null);
    }
}
