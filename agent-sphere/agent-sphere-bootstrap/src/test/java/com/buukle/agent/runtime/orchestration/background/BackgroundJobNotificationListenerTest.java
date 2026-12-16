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
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.redisson.api.listener.MessageListener;
import org.redisson.config.Config;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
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
    void init_registersListenerAndSwallowsSubscriptionFailure() {
        RTopic topic = mock(RTopic.class);
        Config config = mock(Config.class);
        when(eventBusClient.getTopic(eq(com.buukle.agent.common.eventbus.DistributedRuntimeConstants
                .TOPIC_BACKGROUND_JOB_SETTLED), any())).thenReturn(topic);
        when(eventBusClient.getConfig()).thenReturn(config);
        when(config.getCodec()).thenReturn(null);

        assertDoesNotThrow(() -> listener.init());

        ArgumentCaptor<MessageListener> captor = ArgumentCaptor.forClass(MessageListener.class);
        verify(topic).addListener(eq(BackgroundJobSettledMessage.class), captor.capture());
        BackgroundJobNotificationListener target = new BackgroundJobNotificationListener(eventBusClient,
                backgroundJobSpi, deliveryService, pendingWaitSpi);
        ReflectionTestUtils.setField(target, "waitResumeDispatcher", waitResumeDispatcher);
        try {
            captor.getValue().onMessage("channel", new BackgroundJobSettledMessage("job-x", 1L, null, "CANCELLED"));
        } catch (Exception e) {
            throw new RuntimeException(e);
        }

        when(eventBusClient.getTopic(anyString(), any())).thenThrow(new IllegalStateException("redis down"));
        assertDoesNotThrow(() -> listener.init());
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
        when(backgroundJobSpi.get("job-5")).thenReturn(null);

        listener.onSettled(new BackgroundJobSettledMessage("job-5", 1L, null, "SUCCEEDED"));

        verify(pendingWaitSpi, never()).triggerReady(anyLong(), anyString(), any());
        verify(waitResumeDispatcher, never()).dispatch(anyLong());
    }

    @Test
    void onSettled_ignoresNullMessageAndHandlesClaimLoss() {
        listener.onSettled(null);
        listener.onSettled(new BackgroundJobSettledMessage(null, 1L, "n", "SUCCEEDED"));
        when(backgroundJobSpi.claimNotification("n-9")).thenReturn(null);
        listener.onSettled(new BackgroundJobSettledMessage("job-9", 1L, "n-9", "SUCCEEDED"));
        verify(deliveryService, never()).deliver(any());
    }

    @Test
    void wakeJobWaits_handlesListFailureAndNullAndEmptyLists() {
        when(backgroundJobSpi.claimNotification("n-list")).thenReturn(new SessionNotificationVO());
        when(pendingWaitSpi.listPendingByJobId("job-list")).thenThrow(new IllegalStateException("db down"));
        listener.onSettled(new BackgroundJobSettledMessage("job-list", 1L, "n-list", "SUCCEEDED"));
        verify(deliveryService).deliver(any());

        when(pendingWaitSpi.listPendingByJobId("job-null")).thenReturn(null);
        listener.onSettled(new BackgroundJobSettledMessage("job-null", 1L, null, "SUCCEEDED"));
        when(pendingWaitSpi.listPendingByJobId("job-empty")).thenReturn(List.of());
        listener.onSettled(new BackgroundJobSettledMessage("job-empty", 1L, null, "SUCCEEDED"));
    }

    @Test
    void wakeJobWaits_fillsNullWaitEntriesAndUsesAllResultFallbacks() {
        PendingWaitVO nullEntry = null;
        PendingWaitVO noId = jobWait(1L, "job-mix", 10L);
        noId.setId(null);
        PendingWaitVO noSuspension = jobWait(2L, "job-mix", null);
        PendingWaitVO ready = jobWait(3L, "job-mix", 11L);
        ready.setStatus(WaitConstants.READY_STATUS);
        when(pendingWaitSpi.listPendingByJobId("job-mix"))
                .thenReturn(java.util.Arrays.asList(nullEntry, noId, noSuspension, ready));
        when(backgroundJobSpi.get("job-mix")).thenReturn(null);
        ReflectionTestUtils.setField(listener, "waitResumeDispatcher", null);

        listener.onSettled(new BackgroundJobSettledMessage("job-mix", 1L, null, "SUCCEEDED"));

        verify(pendingWaitSpi, never()).triggerReady(anyLong(), anyString(), any());
    }

    @Test
    void wakeJobWaits_usesSummaryOrErrorMessageAndSwallowsTriggerFailure() {
        BackgroundJobVO summary = new BackgroundJobVO();
        summary.setResultSummary("summary");
        PendingWaitVO failedTrigger = jobWait(4L, "job-fail", 12L);
        when(pendingWaitSpi.listPendingByJobId("job-fail")).thenReturn(List.of(failedTrigger));
        when(backgroundJobSpi.get("job-fail")).thenReturn(summary);
        when(pendingWaitSpi.triggerReady(4L, WaitConstants.OUTCOME_SETTLED, "summary"))
                .thenThrow(new IllegalStateException("trigger fail"));
        listener.onSettled(new BackgroundJobSettledMessage("job-fail", 1L, null, "SUCCEEDED"));

        BackgroundJobVO error = new BackgroundJobVO();
        error.setErrorMessage("error");
        PendingWaitVO falseTrigger = jobWait(5L, "job-false", 13L);
        when(pendingWaitSpi.listPendingByJobId("job-false")).thenReturn(List.of(falseTrigger));
        when(backgroundJobSpi.get("job-false")).thenReturn(error);
        when(pendingWaitSpi.triggerReady(5L, WaitConstants.OUTCOME_SETTLED, "error")).thenReturn(false);
        listener.onSettled(new BackgroundJobSettledMessage("job-false", 1L, null, "SUCCEEDED"));
    }

    @Test
    void notificationDeliveryFailureRequeuesNotification() {
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-err");
        when(backgroundJobSpi.claimNotification("n-err")).thenReturn(claimed);
        when(pendingWaitSpi.listPendingByJobId("job-err")).thenReturn(List.of());
        doThrow(new IllegalStateException("deliver fail")).when(deliveryService).deliver(claimed);

        listener.onSettled(new BackgroundJobSettledMessage("job-err", 1L, "n-err", "SUCCEEDED"));

        verify(backgroundJobSpi).requeueNotification("n-err");
    }

    @Test
    void wakeTrueButMarkDeliveredFailureRequeuesNotification() {
        PendingWaitVO wait = jobWait(6L, "job-mark", 14L);
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-mark");
        when(backgroundJobSpi.claimNotification("n-mark")).thenReturn(claimed);
        when(pendingWaitSpi.listPendingByJobId("job-mark")).thenReturn(List.of(wait));
        lenient().when(backgroundJobSpi.get("job-mark")).thenReturn(new BackgroundJobVO());
        when(pendingWaitSpi.triggerReady(6L, WaitConstants.OUTCOME_SETTLED, null)).thenReturn(true);
        doThrow(new IllegalStateException("mark fail")).when(backgroundJobSpi).markNotificationDelivered("n-mark");

        listener.onSettled(new BackgroundJobSettledMessage("job-mark", 1L, "n-mark", "SUCCEEDED"));

        verify(backgroundJobSpi).requeueNotification("n-mark");
    }
}
