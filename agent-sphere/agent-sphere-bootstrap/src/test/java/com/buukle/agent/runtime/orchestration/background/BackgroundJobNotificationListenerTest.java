package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.runtime.orchestration.wait.PendingWaitWakeScheduler;
import com.buukle.agent.runtime.orchestration.wait.WaitResumeDispatcher;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import org.springframework.test.util.ReflectionTestUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RedissonClient;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A settled job wakes a run suspended in wait(jobId) with the result and suppresses the duplicate notification. */
@ExtendWith(MockitoExtension.class)
class BackgroundJobNotificationListenerTest {

    @Mock
    RedissonClient eventBusClient;
    @Mock
    BackgroundJobSpi backgroundJobSpi;
    @Mock
    BackgroundNotificationDeliveryService deliveryService;
    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    PendingWaitWakeScheduler waitWakeScheduler;
    @Mock
    WaitResumeDispatcher waitResumeDispatcher;

    BackgroundJobNotificationListener listener;

    @BeforeEach
    void setUp() {
        listener = new BackgroundJobNotificationListener(eventBusClient, backgroundJobSpi,
                deliveryService, pendingWaitSpi, waitWakeScheduler);
    }

    private static PendingWaitVO jobWait() {
        PendingWaitVO vo = new PendingWaitVO();
        vo.setId(9L);
        vo.setKind("JOB");
        vo.setReason("job-1");
        return vo;
    }

    @Test
    void settledJobWakesWaitingRunAndSuppressesTheDuplicateNotification() {
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-1");
        when(backgroundJobSpi.claimNotification("n-1")).thenReturn(claimed);
        when(pendingWaitSpi.listPendingByJobId("job-1")).thenReturn(List.of(jobWait()));
        when(waitWakeScheduler.wakeNow(9L)).thenReturn(true);

        listener.onSettled(new BackgroundJobSettledMessage("job-1", 1L, "n-1", "SUCCEEDED"));

        verify(waitWakeScheduler).wakeNow(9L);
        verify(backgroundJobSpi).markNotificationDelivered("n-1");
        verify(deliveryService, never()).deliver(any());
    }

    @Test
    void alreadyReadySuspensionConditionIsDispatchedAndSuppressesTheNotification() {
        PendingWaitVO ready = new PendingWaitVO();
        ready.setId(10L);
        ready.setKind("JOB");
        ready.setReason("job-4");
        ready.setSuspensionId(77L);
        ready.setStatus(WaitConstants.READY_STATUS);
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-4");
        ReflectionTestUtils.setField(listener, "waitResumeDispatcher", waitResumeDispatcher);
        when(backgroundJobSpi.claimNotification("n-4")).thenReturn(claimed);
        when(pendingWaitSpi.listPendingByJobId("job-4")).thenReturn(List.of(ready));
        when(backgroundJobSpi.get("job-4")).thenReturn(new com.buukle.agent.instance.dtvo.vo.BackgroundJobVO());

        listener.onSettled(new BackgroundJobSettledMessage("job-4", 1L, "n-4", "SUCCEEDED"));

        verify(waitResumeDispatcher).dispatch(77L);
        verify(pendingWaitSpi, never()).triggerReady(any(Long.class), anyString(), anyString());
        verify(backgroundJobSpi).markNotificationDelivered("n-4");
        verify(deliveryService, never()).deliver(any());
    }

    @Test
    void deliversNotificationWhenNoRunIsWaitingOnTheJob() {
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-2");
        when(backgroundJobSpi.claimNotification("n-2")).thenReturn(claimed);
        when(pendingWaitSpi.listPendingByJobId("job-2")).thenReturn(List.of());

        listener.onSettled(new BackgroundJobSettledMessage("job-2", 1L, "n-2", "SUCCEEDED"));

        verify(deliveryService).deliver(claimed);
        verify(backgroundJobSpi).markNotificationDelivered("n-2");
    }

    @Test
    void terminalWithoutNotificationStillWakesWaitingRun() {
        when(pendingWaitSpi.listPendingByJobId("job-3")).thenReturn(List.of(jobWait()));
        when(waitWakeScheduler.wakeNow(9L)).thenReturn(true);

        listener.onSettled(new BackgroundJobSettledMessage("job-3", 1L, null, "CANCELLED"));

        verify(waitWakeScheduler).wakeNow(9L);
        verify(backgroundJobSpi, never()).claimNotification(anyString());
        verify(deliveryService, never()).deliver(any());
    }
}
