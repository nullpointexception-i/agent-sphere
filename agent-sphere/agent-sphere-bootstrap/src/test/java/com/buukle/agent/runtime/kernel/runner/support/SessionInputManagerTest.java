package com.buukle.agent.runtime.kernel.runner.support;

import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.instance.dtvo.vo.SessionInputMessageVO;
import com.buukle.agent.instance.spi.AgentInputMessageSpi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RBucket;
import org.redisson.api.RList;
import org.redisson.api.RLock;
import org.redisson.api.RMapCache;
import org.redisson.api.RedissonClient;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SessionInputManagerTest {

    private static final Long SESSION_ID = 7L;

    @Mock
    RedissonClient redissonClient;
    @Mock
    AgentInputMessageSpi inputMessageSpi;
    @Mock
    RBucket<SessionInputManager.InputMessage> steerBucket;
    @Mock
    RList<SessionInputManager.InputMessage> queueList;
    @Mock
    RLock lock;
    @Mock
    RMapCache<String, String> consumedMap;

    SessionInputManager manager;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        manager = new SessionInputManager(redissonClient, inputMessageSpi);
        lenient().when(redissonClient.getLock(DistributedRuntimeConstants.sessionQueueLockKey(SESSION_ID)))
                .thenReturn(lock);
        lenient().when(redissonClient.<SessionInputManager.InputMessage>getBucket(
                        DistributedRuntimeConstants.sessionSteerKey(SESSION_ID)))
                .thenReturn(steerBucket);
        lenient().when(redissonClient.<SessionInputManager.InputMessage>getList(
                        DistributedRuntimeConstants.sessionQueueKey(SESSION_ID)))
                .thenReturn(queueList);
        lenient().when(redissonClient.<String, String>getMapCache(
                        DistributedRuntimeConstants.sessionQueueConsumedKey(SESSION_ID)))
                .thenReturn(consumedMap);
    }

    @Test
    void promoteInput_mergesWaitResumeWithQueuedBackgroundResult() {
        SessionInputManager.InputMessage steer = new SessionInputManager.InputMessage(
                "steer-1", "[waited] 15000ms elapsed", 3L, 1L, true, List.of(), null, null);
        SessionInputMessageVO persisted = new SessionInputMessageVO();
        persisted.setMessageId("background-1");
        persisted.setSessionId(SESSION_ID);
        persisted.setSource("BACKGROUND");
        persisted.setMode("APPEND");
        persisted.setText("<background-result kind=\"subagent\">draft</background-result>");
        when(steerBucket.getAndDelete()).thenReturn(steer);
        when(inputMessageSpi.claimNextAppendPending(SESSION_ID)).thenReturn(persisted);

        SessionInputManager.InputMessage promoted = manager.promoteInput(SESSION_ID);

        assertEquals("background-1", promoted.queueId());
        assertEquals("BACKGROUND", promoted.source());
        assertTrue(promoted.isClarificationResume());
        assertTrue(promoted.text().startsWith("[waited] 15000ms elapsed"));
        assertTrue(promoted.text().contains("<background-result kind=\"subagent\">draft</background-result>"));
        verify(inputMessageSpi).claimNextAppendPending(SESSION_ID);
    }

    @Test
    void promoteInput_returnsTransientSteerWhenNoPersistedInputExists() {
        SessionInputManager.InputMessage steer = new SessionInputManager.InputMessage(
                "steer-1", "[waited] 1000ms elapsed", 3L, 1L, true, List.of(), null, null);
        when(steerBucket.getAndDelete()).thenReturn(steer);
        when(inputMessageSpi.claimNextAppendPending(SESSION_ID)).thenReturn(null);

        SessionInputManager.InputMessage promoted = manager.promoteInput(SESSION_ID);

        assertEquals("steer-1", promoted.queueId());
        assertTrue(promoted.isClarificationResume());
        verify(consumedMap).put(org.mockito.ArgumentMatchers.eq("steer-1"),
                org.mockito.ArgumentMatchers.eq("CONSUMED"), anyLong(), org.mockito.ArgumentMatchers.any());
    }

    @Test
    void promoteInput_returnsNullWhenAllSourcesAreEmpty() {
        when(steerBucket.getAndDelete()).thenReturn(null);
        when(inputMessageSpi.claimNextAppendPending(SESSION_ID)).thenReturn(null);
        when(queueList.isEmpty()).thenReturn(true);

        assertNull(manager.promoteInput(SESSION_ID));
        verify(inputMessageSpi, org.mockito.Mockito.never()).markConsumed(anyString(), anyLong(), anyLong());
    }
}
