package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.instance.domain.AgentBackgroundJob;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import com.buukle.agent.instance.domain.AgentSessionNotification;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.repository.AgentBackgroundJobMapper;
import com.buukle.agent.instance.repository.AgentSessionNotificationMapper;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BackgroundJobServiceImplTest {

    @Mock
    AgentBackgroundJobMapper jobMapper;
    @Mock
    AgentSessionNotificationMapper notificationMapper;
    @Mock
    AgentTimelineSpi timelineSpi;
    @Mock
    RedissonClient redissonClient;
    @Mock
    RedissonClient eventBusRedissonClient;

    BackgroundJobServiceImpl service;
    AgentBackgroundJob stored;

    @BeforeAll
    static void initMybatisLambdaCache() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), "fixture"), AgentBackgroundJob.class);
    }

    @BeforeEach
    void setUp() {
        service = new BackgroundJobServiceImpl(jobMapper, notificationMapper, timelineSpi,
                event -> {}, redissonClient, eventBusRedissonClient);
        lenient().when(eventBusRedissonClient.getTopic(anyString(), any())).thenReturn(mock(RTopic.class));
        lenient().when(eventBusRedissonClient.getConfig()).thenReturn(null);
    }

    private BackgroundJobStartCommand command(String deliveryMode) {
        return BackgroundJobStartCommand.builder()
                .jobId("job-1")
                .sessionId(1L)
                .runId(2L)
                .callId("call-1")
                .toolName("shell")
                .displayNameCn("Shell")
                .displayNameEn("Shell")
                .channel("LOCAL_DEVICE")
                .deliveryMode(deliveryMode)
                .timeoutSeconds(10L)
                .build();
    }

    @Test
    void syncStartAndSettleNeverTouchTimelineOrNotification() {
        BackgroundJobVO started = service.start(command(BackgroundJobConstants.DELIVERY_MODE_SYNC));
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_SYNC, started.getDeliveryMode());
        verify(timelineSpi, never()).recordBackgroundJob(any(), any(), any(), any(), any(), any(), any());
        verify(eventBusRedissonClient, never()).getTopic(anyString(), any());

        stored = new AgentBackgroundJob();
        stored.setJobId("job-1");
        stored.setSessionId(1L);
        stored.setRunId(2L);
        stored.setCallId("call-1");
        stored.setToolName("shell");
        stored.setDisplayNameCn("Shell");
        stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_SYNC);
        stored.setStatus(BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenReturn(1);

        boolean settled = service.settle(BackgroundJobResult.builder()
                .jobId("job-1")
                .status(BackgroundJobStatus.SUCCEEDED.name())
                .resultJson("{\"ok\":true}")
                .build());

        assertTrue(settled);
        verify(timelineSpi, never()).updateBackgroundJob(any(), any(), any(), any(), any());
        verify(notificationMapper, never()).insert(any(AgentSessionNotification.class));
    }

    @Test
    void backgroundStartAndSettleWriteTimelineAndOneNotification() {
        service.start(command(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND));
        verify(timelineSpi).recordBackgroundJob(any(), any(), any(), any(), any(), any(), any());

        stored = new AgentBackgroundJob();
        stored.setJobId("job-1");
        stored.setSessionId(1L);
        stored.setRunId(2L);
        stored.setCallId("call-1");
        stored.setToolName("shell");
        stored.setDisplayNameCn("Shell");
        stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND);
        stored.setStatus(BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenReturn(1);

        service.settle(BackgroundJobResult.builder()
                .jobId("job-1")
                .status(BackgroundJobStatus.SUCCEEDED.name())
                .resultJson("{\"ok\":true}")
                .build());

        verify(timelineSpi).updateBackgroundJob(any(), any(), any(), any(), any());
        ArgumentCaptor<AgentSessionNotification> notification =
                ArgumentCaptor.forClass(AgentSessionNotification.class);
        verify(notificationMapper).insert(notification.capture());
        assertEquals(BackgroundJobConstants.SOURCE_TYPE_BACKGROUND_JOB,
                notification.getValue().getSourceType());
        assertEquals("job-1", notification.getValue().getSourceId());
    }

    @Test
    void awaitTerminalReturnsImmediatelyWhenAlreadySettled() {
        stored = new AgentBackgroundJob();
        stored.setJobId("job-1");
        stored.setStatus(BackgroundJobStatus.SUCCEEDED.name());
        stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_SYNC);
        when(jobMapper.selectOne(any())).thenReturn(stored);

        BackgroundJobVO vo = service.awaitTerminal("job-1", 1000);

        assertEquals(BackgroundJobStatus.SUCCEEDED.name(), vo.getStatus());
    }

    @Test
    void awaitTerminalReturnsRunningJobOnTimeoutAndNullForBlankId() {
        assertTrue(service.awaitTerminal(" ", 10) == null);
        stored = new AgentBackgroundJob();
        stored.setJobId("job-1");
        stored.setStatus(BackgroundJobStatus.RUNNING.name());
        stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_SYNC);
        when(jobMapper.selectOne(any())).thenReturn(stored);

        long start = System.nanoTime();
        BackgroundJobVO vo = service.awaitTerminal("job-1", 25);

        long elapsedMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
        assertEquals(BackgroundJobStatus.RUNNING.name(), vo.getStatus());
        assertTrue(elapsedMs >= 15, "expected to wait for timeout, elapsed=" + elapsedMs);
    }

    @Test
    void awaitTerminalWakesWhenSettleCommits() throws Exception {
        stored = new AgentBackgroundJob();
        stored.setJobId("job-1");
        stored.setSessionId(1L);
        stored.setRunId(2L);
        stored.setCallId("call-1");
        stored.setToolName("shell");
        stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_SYNC);
        stored.setStatus(BackgroundJobStatus.RUNNING.name());
        CountDownLatch lookups = new CountDownLatch(2);
        when(jobMapper.selectOne(any())).thenAnswer(inv -> {
            lookups.countDown();
            return stored;
        });
        when(jobMapper.update(any(), any())).thenReturn(1);

        AtomicReference<BackgroundJobVO> result = new AtomicReference<>();
        Thread waiter = new Thread(() -> result.set(service.awaitTerminal("job-1", 3000)));
        waiter.start();
        assertTrue(lookups.await(2, TimeUnit.SECONDS), "waiter should re-check the DB after registering");
        service.settle(BackgroundJobResult.builder()
                .jobId("job-1")
                .status(BackgroundJobStatus.SUCCEEDED.name())
                .resultSummary("done")
                .build());
        waiter.join(3000);

        assertEquals(BackgroundJobStatus.SUCCEEDED.name(),
                result.get() == null ? null : result.get().getStatus());
    }
}
