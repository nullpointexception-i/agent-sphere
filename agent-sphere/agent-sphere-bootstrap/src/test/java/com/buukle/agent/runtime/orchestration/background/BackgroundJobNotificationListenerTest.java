package com.buukle.agent.runtime.orchestration.background;

import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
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

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A settled BACKGROUND job delivers its durable notification exactly once through the claim winner. */
@ExtendWith(MockitoExtension.class)
class BackgroundJobNotificationListenerTest {

    @Mock
    RedissonClient eventBusClient;
    @Mock
    BackgroundJobSpi backgroundJobSpi;
    @Mock
    BackgroundNotificationDeliveryService deliveryService;

    BackgroundJobNotificationListener listener;

    @BeforeEach
    void setUp() {
        listener = new BackgroundJobNotificationListener(eventBusClient, backgroundJobSpi, deliveryService);
    }

    @Test
    void init_registersListenerAndSwallowsSubscriptionFailure() {
        RTopic topic = mock(RTopic.class);
        Config config = mock(Config.class);
        when(eventBusClient.getTopic(eq(DistributedRuntimeConstants.TOPIC_BACKGROUND_JOB_SETTLED), any()))
                .thenReturn(topic);
        when(eventBusClient.getConfig()).thenReturn(config);
        when(config.getCodec()).thenReturn(null);

        assertDoesNotThrow(() -> listener.init());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<MessageListener<BackgroundJobSettledMessage>> captor =
                ArgumentCaptor.forClass(MessageListener.class);
        verify(topic).addListener(eq(BackgroundJobSettledMessage.class), captor.capture());
        BackgroundJobNotificationListener target = new BackgroundJobNotificationListener(
                eventBusClient, backgroundJobSpi, deliveryService);
        try {
            captor.getValue().onMessage("channel", new BackgroundJobSettledMessage("job-x", 1L, null, "CANCELLED"));
            captor.getValue().onMessage("channel", new BackgroundJobSettledMessage("job-x", 1L, "n-x", "SUCCEEDED"));
            verify(backgroundJobSpi).claimNotification("n-x");
        } catch (Exception e) {
            throw new RuntimeException(e);
        }

        when(eventBusClient.getTopic(anyString(), any())).thenThrow(new IllegalStateException("redis down"));
        assertDoesNotThrow(() -> listener.init());
    }

    @Test
    void deliversClaimedNotificationAndMarksItDelivered() {
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-1");
        when(backgroundJobSpi.claimNotification("n-1")).thenReturn(claimed);

        listener.onSettled(new BackgroundJobSettledMessage("job-1", 1L, "n-1", "SUCCEEDED"));

        verify(deliveryService).deliver(claimed);
        verify(backgroundJobSpi).markNotificationDelivered("n-1");
    }

    @Test
    void ignoresSettledMessagesWithoutNotificationOrClaim() {
        listener.onSettled(null);
        listener.onSettled(new BackgroundJobSettledMessage(null, 1L, "n", "SUCCEEDED"));
        listener.onSettled(new BackgroundJobSettledMessage("job-sync", 1L, null, "SUCCEEDED"));
        when(backgroundJobSpi.claimNotification("n-lost")).thenReturn(null);
        listener.onSettled(new BackgroundJobSettledMessage("job-lost", 1L, "n-lost", "SUCCEEDED"));

        verify(deliveryService, never()).deliver(any());
        verify(backgroundJobSpi, never()).markNotificationDelivered(anyString());
    }

    @Test
    void notificationDeliveryFailureRequeuesNotification() {
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-err");
        when(backgroundJobSpi.claimNotification("n-err")).thenReturn(claimed);
        doThrow(new IllegalStateException("deliver fail")).when(deliveryService).deliver(claimed);

        listener.onSettled(new BackgroundJobSettledMessage("job-err", 1L, "n-err", "SUCCEEDED"));

        verify(backgroundJobSpi).requeueNotification("n-err");
        verify(backgroundJobSpi, never()).markNotificationDelivered("n-err");
    }

    @Test
    void markDeliveredFailureRequeuesNotification() {
        SessionNotificationVO claimed = new SessionNotificationVO();
        claimed.setNotificationId("n-mark");
        when(backgroundJobSpi.claimNotification("n-mark")).thenReturn(claimed);
        doThrow(new IllegalStateException("mark fail")).when(backgroundJobSpi).markNotificationDelivered("n-mark");

        listener.onSettled(new BackgroundJobSettledMessage("job-mark", 1L, "n-mark", "SUCCEEDED"));

        verify(backgroundJobSpi).requeueNotification("n-mark");
    }
}
