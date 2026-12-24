package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentBackgroundJob;
import com.buukle.agent.instance.domain.AgentSessionNotification;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.event.BackgroundJobCancelledEvent;
import com.buukle.agent.instance.dtvo.event.BackgroundJobDetachedEvent;
import com.buukle.agent.instance.dtvo.vo.AgentToolCallRecordVO;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;
import com.buukle.agent.instance.repository.AgentBackgroundJobMapper;
import com.buukle.agent.instance.repository.AgentSessionNotificationMapper;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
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
    AgentToolCallRecordSpi toolCallRecordSpi;
    @Mock
    ApplicationEventPublisher eventPublisher;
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
                toolCallRecordSpi, eventPublisher, redissonClient, eventBusRedissonClient, raw -> raw);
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

    private AgentBackgroundJob storedJob(String mode, String status) {
        AgentBackgroundJob job = new AgentBackgroundJob();
        job.setJobId("job-1");
        job.setSessionId(1L);
        job.setRunId(2L);
        job.setCallId("call-1");
        job.setToolName("shell");
        job.setDisplayNameCn("Shell");
        job.setDisplayNameEn("Shell");
        job.setChannel("LOCAL_DEVICE");
        job.setConnectionId(82L);
        job.setDeliveryMode(mode);
        job.setStatus(status);
        return job;
    }

    private AgentToolCallRecordVO record(long id) {
        AgentToolCallRecordVO record = new AgentToolCallRecordVO();
        record.setId(id);
        record.setSessionId(1L);
        record.setRunId(2L);
        record.setCallId("call-1");
        record.setToolName("shell");
        record.setStatus("RUNNING");
        return record;
    }

    @Test
    void syncStartAndSettleNeverTouchTimelineOrNotification() {
        BackgroundJobVO started = service.start(command(BackgroundJobConstants.DELIVERY_MODE_SYNC));
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_SYNC, started.getDeliveryMode());
        verify(timelineSpi, never()).recordBackgroundJob(any(), any(), any(), any(), any(), any(), any());
        verify(eventBusRedissonClient, never()).getTopic(anyString(), any());

        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setStatus(BackgroundJobStatus.SUCCEEDED.name());
            return 1;
        });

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

        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setStatus(BackgroundJobStatus.SUCCEEDED.name());
            return 1;
        });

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
    void getExposesArgumentsAndStartedAtMillis() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name());
        stored.setArgumentsJson("{\"argv\":[\"npm.cmd\",\"run\",\"dev\"]}");
        stored.setStartedAt(java.time.LocalDateTime.of(2026, 12, 20, 22, 0, 0));
        when(jobMapper.selectOne(any())).thenReturn(stored);

        BackgroundJobVO job = service.get("job-1");

        assertEquals("{\"argv\":[\"npm.cmd\",\"run\",\"dev\"]}", job.getArgumentsJson());
        assertNotNull(job.getStartedAtMs());
        assertEquals("2026-12-20T22:00", job.getStartedAt());
    }

    @Test
    void awaitSyncOutcomeReturnsTerminalImmediately() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.SUCCEEDED.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);

        SyncWaitOutcome outcome = service.awaitSyncOutcome("job-1", 1000);

        SyncWaitOutcome.Terminal terminal = assertInstanceOf(SyncWaitOutcome.Terminal.class, outcome);
        assertEquals(BackgroundJobStatus.SUCCEEDED.name(), terminal.job().getStatus());
    }

    @Test
    void awaitSyncOutcomeReturnsDetachedForBackgroundModeEvenWhenTerminal() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.SUCCEEDED.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);

        SyncWaitOutcome outcome = service.awaitSyncOutcome("job-1", 1000);

        assertInstanceOf(SyncWaitOutcome.Detached.class, outcome);
        assertInstanceOf(SyncWaitOutcome.TimedOut.class, service.awaitSyncOutcome(" ", 10));
    }

    @Test
    void awaitSyncOutcomeTimeoutCancelsOnlySyncJob() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setStatus(BackgroundJobStatus.CANCELLED.name());
            return 1;
        });

        long start = System.nanoTime();
        SyncWaitOutcome outcome = service.awaitSyncOutcome("job-1", 25);

        long elapsedMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
        assertInstanceOf(SyncWaitOutcome.TimedOut.class, outcome);
        assertTrue(elapsedMs >= 15, "expected to wait for timeout, elapsed=" + elapsedMs);
        verify(jobMapper).update(any(), any());
    }

    @Test
    void awaitSyncOutcomeTimeoutReturnsDetachedWhenConcurrentDetachWins() throws Exception {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name());
        CountDownLatch lookups = new CountDownLatch(2);
        when(jobMapper.selectOne(any())).thenAnswer(inv -> {
            lookups.countDown();
            return stored;
        });
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            if (BackgroundJobConstants.DELIVERY_MODE_SYNC.equals(stored.getDeliveryMode())) {
                stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND);
            } else {
                stored.setStatus(BackgroundJobStatus.CANCELLED.name());
            }
            return 1;
        });
        when(toolCallRecordSpi.getById(11L)).thenReturn(record(11L));

        AtomicReference<SyncWaitOutcome> result = new AtomicReference<>();
        Thread waiter = new Thread(() -> result.set(service.awaitSyncOutcome("job-1", 3000)));
        waiter.start();
        assertTrue(lookups.await(2, TimeUnit.SECONDS));

        BackgroundJobVO detached = service.detachToBackground(1L, 11L, "tester");
        waiter.join(3000);

        assertEquals(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, detached.getDeliveryMode());
        assertInstanceOf(SyncWaitOutcome.Detached.class, result.get());
        assertEquals(BackgroundJobStatus.RUNNING.name(), stored.getStatus());
    }

    @Test
    void awaitSyncOutcomeWakesWhenSettleCommits() throws Exception {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name());
        CountDownLatch lookups = new CountDownLatch(2);
        when(jobMapper.selectOne(any())).thenAnswer(inv -> {
            lookups.countDown();
            return stored;
        });
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setStatus(BackgroundJobStatus.SUCCEEDED.name());
            return 1;
        });

        AtomicReference<SyncWaitOutcome> result = new AtomicReference<>();
        Thread waiter = new Thread(() -> result.set(service.awaitSyncOutcome("job-1", 3000)));
        waiter.start();
        assertTrue(lookups.await(2, TimeUnit.SECONDS), "waiter should re-check the DB after registering");
        service.settle(BackgroundJobResult.builder()
                .jobId("job-1")
                .status(BackgroundJobStatus.SUCCEEDED.name())
                .resultSummary("done")
                .build());
        waiter.join(3000);

        SyncWaitOutcome.Terminal terminal = assertInstanceOf(SyncWaitOutcome.Terminal.class, result.get());
        assertEquals(BackgroundJobStatus.SUCCEEDED.name(), terminal.job().getStatus());
    }

    @Test
    void detachToBackgroundMarksToolCallAndPromotesTimelineRow() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name());
        when(toolCallRecordSpi.getById(11L)).thenReturn(record(11L));
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND);
            return 1;
        });

        BackgroundJobVO result = service.detachToBackground(1L, 11L, "tester");

        assertEquals(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, result.getDeliveryMode());
        assertNotNull(result.getDeadlineAt());
        verify(toolCallRecordSpi).markBackgroundTask(11L);
        verify(timelineSpi).promoteToolRowToBackgroundJob(eq(1L), eq(2L), eq(11L), eq("job-1"),
                eq("RUNNING"), eq("LOCAL_DEVICE"), eq("Shell"));
        ArgumentCaptor<Object> events = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, atLeastOnce()).publishEvent(events.capture());
        assertTrue(events.getAllValues().stream().anyMatch(e -> e instanceof BackgroundJobDetachedEvent));
    }

    @Test
    void reconcileMarksDeadOwnerInterruptedAndPublishesCancelEvent() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name());
        stored.setOwnerInstance(null);
        when(jobMapper.selectList(any())).thenReturn(List.of(stored));
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setStatus(BackgroundJobStatus.INTERRUPTED.name());
            return 1;
        });

        service.reconcileSession(1L);

        ArgumentCaptor<Object> events = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, atLeastOnce()).publishEvent(events.capture());
        assertTrue(events.getAllValues().stream().anyMatch(e -> e instanceof BackgroundJobCancelledEvent));
    }

    @Test
    void detachToBackgroundIsIdempotentAndRejectsInvalidStates() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name());
        when(toolCallRecordSpi.getById(11L)).thenReturn(record(11L));
        when(jobMapper.selectOne(any())).thenReturn(stored);

        BackgroundJobVO idempotent = service.detachToBackground(1L, 11L, "tester");
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, idempotent.getDeliveryMode());
        verify(jobMapper, never()).update(any(), any());
        verify(timelineSpi, never()).promoteToolRowToBackgroundJob(any(), any(), any(), any(), any(), any(), any());

        when(toolCallRecordSpi.getById(12L)).thenReturn(null);
        BizException missing = assertThrows(BizException.class,
                () -> service.detachToBackground(1L, 12L, "tester"));
        assertEquals(CommonErrorCode.RESOURCE_NOT_FOUND.getCode(), missing.getErrorCode());

        stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_SYNC);
        stored.setStatus(BackgroundJobStatus.SUCCEEDED.name());
        BizException conflict = assertThrows(BizException.class,
                () -> service.detachToBackground(1L, 11L, "tester"));
        assertEquals(CommonErrorCode.CONFLICT.getCode(), conflict.getErrorCode());
    }

    @Test
    void promoteToBackgroundMovesSyncJobWithoutDetachedDeviceEvent() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name());
        when(toolCallRecordSpi.getByRunAndCallId(2L, "call-1")).thenReturn(record(11L));
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND);
            return 1;
        });

        BackgroundJobVO result = service.promoteToBackground("job-1");

        assertEquals(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, result.getDeliveryMode());
        assertNotNull(result.getDeadlineAt());
        verify(toolCallRecordSpi).markBackgroundTask(11L);
        verify(timelineSpi).promoteToolRowToBackgroundJob(eq(1L), eq(2L), eq(11L), eq("job-1"),
                eq("RUNNING"), eq("LOCAL_DEVICE"), eq("Shell"));
        ArgumentCaptor<Object> events = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, atLeastOnce()).publishEvent(events.capture());
        assertTrue(events.getAllValues().stream().noneMatch(e -> e instanceof BackgroundJobDetachedEvent));
    }

    @Test
    void promoteToBackgroundIsIdempotentForBackgroundAndTerminalJobs() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenAnswer(inv -> stored);

        BackgroundJobVO background = service.promoteToBackground("job-1");
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, background.getDeliveryMode());
        verify(jobMapper, never()).update(any(), any());

        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.SUCCEEDED.name());
        BackgroundJobVO terminal = service.promoteToBackground("job-1");
        assertEquals(BackgroundJobStatus.SUCCEEDED.name(), terminal.getStatus());
        verify(jobMapper, never()).update(any(), any());
        assertNull(service.promoteToBackground(null));
    }

    @Test
    void detachAllForegroundConvertsRunningSyncJobs() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_SYNC, BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectList(any())).thenReturn(List.of(stored));
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(toolCallRecordSpi.getByRunAndCallId(2L, "call-1")).thenReturn(record(11L));
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND);
            return 1;
        });

        List<BackgroundJobVO> converted = service.detachAllForeground(1L, "tester");

        assertEquals(1, converted.size());
        assertEquals(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, converted.get(0).getDeliveryMode());
        assertTrue(service.detachAllForeground(null, "tester").isEmpty());
    }

    @Test
    void cancelCallerCreatesNotificationAndTimelineUpdate() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setStatus(BackgroundJobStatus.CANCELLED.name());
            return 1;
        });

        BackgroundJobVO cancelled = service.cancel("job-1", "tester");

        assertEquals(BackgroundJobStatus.CANCELLED.name(), cancelled.getStatus());
        verify(timelineSpi).updateBackgroundJob(eq(1L), eq("job-1"), eq("CANCELLED"), eq("CANCELLED"), eq("Shell"));
        ArgumentCaptor<AgentSessionNotification> notification = ArgumentCaptor.forClass(AgentSessionNotification.class);
        verify(notificationMapper).insert(notification.capture());
        assertNotNull(notification.getValue().getNotificationId());
        ArgumentCaptor<Object> events = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, atLeastOnce()).publishEvent(events.capture());
        assertTrue(events.getAllValues().stream().anyMatch(e -> e instanceof BackgroundJobCancelledEvent));
    }

    @Test
    void cancelQuietSkipsNotificationButStillUpdatesCardAndRemoteCancelEvent() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.RUNNING.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);
        when(jobMapper.update(any(), any())).thenAnswer(inv -> {
            stored.setStatus(BackgroundJobStatus.CANCELLED.name());
            return 1;
        });

        BackgroundJobVO cancelled = service.cancelQuiet("job-1", "tester");

        assertEquals(BackgroundJobStatus.CANCELLED.name(), cancelled.getStatus());
        verify(notificationMapper, never()).insert(any(AgentSessionNotification.class));
        verify(timelineSpi).updateBackgroundJob(any(), any(), any(), any(), any());
        ArgumentCaptor<Object> events = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, atLeastOnce()).publishEvent(events.capture());
        BackgroundJobCancelledEvent cancelEvent = events.getAllValues().stream()
                .filter(e -> e instanceof BackgroundJobCancelledEvent)
                .map(e -> (BackgroundJobCancelledEvent) e)
                .findFirst().orElse(null);
        assertNotNull(cancelEvent);
        assertTrue(cancelEvent.quiet());
    }

    @Test
    void cancelTerminalJobIsNoOp() {
        stored = storedJob(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND, BackgroundJobStatus.SUCCEEDED.name());
        when(jobMapper.selectOne(any())).thenReturn(stored);

        BackgroundJobVO result = service.cancel("job-1", "tester");

        assertEquals(BackgroundJobStatus.SUCCEEDED.name(), result.getStatus());
        verify(jobMapper, never()).update(any(), any());
        verify(notificationMapper, never()).insert(any(AgentSessionNotification.class));
    }
}
