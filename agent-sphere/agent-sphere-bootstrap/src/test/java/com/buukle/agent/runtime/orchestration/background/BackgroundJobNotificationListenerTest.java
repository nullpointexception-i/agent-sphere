package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import com.buukle.agent.runtime.orchestration.wait.WaitResumeDispatcher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RedissonClient;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A settled job marks suspension-backed wait(jobId) conditions READY, dispatches the run, and suppresses the duplicate notification. */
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
    WaitResumeDispatcher waitResumeDispatcher;

    BackgroundJobNotificationListener listener;

    @BeforeEach
    void setUp() {
        listener = new BackgroundJobNotificationListener(eventBusClient, backgroundJobSpi,
                deliveryService, pendingWaitSpi);
        ReflectionTestUtils.setField(listener, "waitResumeDispatcher", waitResumeDispatcher);
    }

    private static PendingWaitVO jobWait(long waitId, String jobId, Long suspensionId) {
        PendingWaitVO vo = new PendingWaitVO();
        vo.setId(waitId);
        vo.setKind("JOB");
        vo.setReason(jobId);
        vo.setSuspensionId(suspensionId);
        vo.setStatus(WaitConstants.WAITING_STATUS);
        return vo;
    }

    @Test
    void settledJobTransitionsConditionReadyDispatchesAndSuppressesNotification() {
        PendingWaitVO wait = jobWait(9L, "job-1", 77L);
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-1");
        when(backgroundJobSpi.claimNotification("n-1")).thenReturn(claimed);
        when(pendingWaitSpi.listPendingByJobId("job-1")).thenReturn(List.of(wait));
        BackgroundJobVO job = new BackgroundJobVO();
        job.setJobId("job-1");
        job.setStatus("SUCCEEDED");
        job.setResultJson("{\"ok\":true}");
        when(backgroundJobSpi.get("job-1")).thenReturn(job);
        when(pendingWaitSpi.triggerReady(9L, WaitConstants.OUTCOME_SETTLED, "{\"ok\":true}"))
                .thenReturn(true);

        listener.onSettled(new BackgroundJobSettledMessage("job-1", 1L, "n-1", "SUCCEEDED"));

        verify(waitResumeDispatcher).dispatch(77L);
        verify(backgroundJobSpi).markNotificationDelivered("n-1");
        verify(deliveryService, never()).deliver(any());
    }

    @Test
    void alreadyReadySuspensionConditionIsDispatchedWithoutSecondCas() {
        PendingWaitVO ready = jobWait(10L, "job-4", 78L);
        ready.setStatus(WaitConstants.READY_STATUS);
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-4");
        when(backgroundJobSpi.claimNotification("n-4")).thenReturn(claimed);
        when(pendingWaitSpi.listPendingByJobId("job-4")).thenReturn(List.of(ready));
        when(backgroundJobSpi.get("job-4")).thenReturn(new BackgroundJobVO());

        listener.onSettled(new BackgroundJobSettledMessage("job-4", 1L, "n-4", "SUCCEEDED"));

        verify(waitResumeDispatcher).dispatch(78L);
        verify(pendingWaitSpi, never()).triggerReady(anyLong(), anyString(), any());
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
    void terminalWithoutNotificationStillDispatchesWait() {
        PendingWaitVO wait = jobWait(11L, "job-3", 79L);
        when(pendingWaitSpi.listPendingByJobId("job-3")).thenReturn(List.of(wait));
        when(backgroundJobSpi.get("job-3")).thenReturn(null);
        when(pendingWaitSpi.triggerReady(11L, WaitConstants.OUTCOME_SETTLED, null)).thenReturn(true);

        listener.onSettled(new BackgroundJobSettledMessage("job-3", 1L, null, "CANCELLED"));

        verify(waitResumeDispatcher).dispatch(79L);
        verify(backgroundJobSpi, never()).claimNotification(anyString());
        verify(deliveryService, never()).deliver(any());
    }

    @Test
    void legacyWaitRowWithoutSuspensionIsIgnored() {
        when(pendingWaitSpi.listPendingByJobId("job-5")).thenReturn(List.of(jobWait(12L, "job-5", null)));

        listener.onSettled(new BackgroundJobSettledMessage("job-5", 1L, null, "SUCCEEDED"));

        verify(pendingWaitSpi, never()).triggerReady(anyLong(), anyString(), any());
        verify(waitResumeDispatcher, never()).dispatch(anyLong());
    }
}
