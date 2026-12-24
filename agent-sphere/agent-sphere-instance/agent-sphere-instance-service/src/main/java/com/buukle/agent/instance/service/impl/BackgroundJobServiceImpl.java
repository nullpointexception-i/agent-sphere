package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.eventbus.BackgroundJobDetachedMessage;
import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentBackgroundJob;
import com.buukle.agent.instance.domain.AgentSessionNotification;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobNotificationPayload;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.enums.BackgroundNotificationStatus;
import com.buukle.agent.instance.dtvo.enums.TimelineState;
import com.buukle.agent.instance.dtvo.event.BackgroundJobCancelledEvent;
import com.buukle.agent.instance.dtvo.event.BackgroundJobDetachedEvent;
import com.buukle.agent.instance.dtvo.vo.AgentToolCallRecordVO;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.dtvo.vo.SyncWaitOutcome;
import com.buukle.agent.instance.repository.AgentBackgroundJobMapper;
import com.buukle.agent.instance.repository.AgentSessionNotificationMapper;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.runtime.kernel.port.vo.BackgroundJobEventType;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.util.json.JsonUtils;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RBucket;
import org.redisson.api.RTopic;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CancellationException;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Slf4j
@Service
public class BackgroundJobServiceImpl implements BackgroundJobSpi {

    private static final long INSTANCE_ALIVE_TTL_SECONDS = 30;
    private static final long INSTANCE_HEARTBEAT_SECONDS = 10;
    /** Polling fallback when Redis pub/sub is unavailable or a wake message is lost. */
    private static final long SYNC_POLL_INTERVAL_MS = 500L;
    /** Audit actor for executor-initiated sync-to-background promotion. */
    private static final String EXECUTOR_PROMOTE_OPERATOR = "local-executor";

    private final AgentBackgroundJobMapper jobMapper;
    private final AgentSessionNotificationMapper notificationMapper;
    private final AgentTimelineSpi timelineSpi;
    private final AgentToolCallRecordSpi toolCallRecordSpi;
    private final ApplicationEventPublisher eventPublisher;
    private final RedissonClient redissonClient;
    private final RedissonClient eventBusRedissonClient;
    private final com.buukle.agent.common.file.ToolResultImageNormalizer toolResultImageNormalizer;

    public BackgroundJobServiceImpl(AgentBackgroundJobMapper jobMapper,
                                    AgentSessionNotificationMapper notificationMapper,
                                    AgentTimelineSpi timelineSpi,
                                    AgentToolCallRecordSpi toolCallRecordSpi,
                                    ApplicationEventPublisher eventPublisher,
                                    RedissonClient redissonClient,
                                    @Qualifier("eventBusRedissonClient") RedissonClient eventBusRedissonClient,
                                    com.buukle.agent.common.file.ToolResultImageNormalizer toolResultImageNormalizer) {
        this.jobMapper = jobMapper;
        this.notificationMapper = notificationMapper;
        this.timelineSpi = timelineSpi;
        this.toolCallRecordSpi = toolCallRecordSpi;
        this.eventPublisher = eventPublisher;
        this.redissonClient = redissonClient;
        this.eventBusRedissonClient = eventBusRedissonClient;
        this.toolResultImageNormalizer = toolResultImageNormalizer;
    }

    private final ConcurrentHashMap<String, List<CompletableFuture<Void>>> waiters = new ConcurrentHashMap<>();

    @PostConstruct
    public void initWaitListener() {
        try {
            RTopic settledTopic = eventBusRedissonClient.getTopic(
                    DistributedRuntimeConstants.TOPIC_BACKGROUND_JOB_SETTLED,
                    eventBusRedissonClient.getConfig().getCodec());
            settledTopic.addListener(BackgroundJobSettledMessage.class, (channel, message) -> {
                if (message != null && message.getJobId() != null) {
                    wakeWaiters(message.getJobId());
                }
            });
            RTopic detachedTopic = eventBusRedissonClient.getTopic(
                    DistributedRuntimeConstants.TOPIC_BACKGROUND_JOB_DETACHED,
                    eventBusRedissonClient.getConfig().getCodec());
            detachedTopic.addListener(BackgroundJobDetachedMessage.class, (channel, message) -> {
                if (message != null && message.getJobId() != null) {
                    wakeWaiters(message.getJobId());
                }
            });
        } catch (Exception e) {
            log.warn("Background job waiter subscription failed: {}", e.getMessage());
        }
    }

    private void wakeWaiters(String jobId) {
        List<CompletableFuture<Void>> futures = waiters.get(jobId);
        if (futures == null || futures.isEmpty()) {
            return;
        }
        for (CompletableFuture<Void> future : futures) {
            future.complete(null);
        }
    }

    private static boolean isTerminal(BackgroundJobVO job) {
        return job != null && BackgroundJobStatus.isTerminalCode(job.getStatus());
    }

    private static SyncWaitOutcome resolveSyncOutcome(BackgroundJobVO job) {
        if (job == null) {
            return null;
        }
        if (BackgroundJobConstants.DELIVERY_MODE_BACKGROUND.equals(job.getDeliveryMode())) {
            return new SyncWaitOutcome.Detached(job);
        }
        if (isTerminal(job)) {
            return new SyncWaitOutcome.Terminal(job);
        }
        return null;
    }

    @Override
    public SyncWaitOutcome awaitSyncOutcome(String jobId, long timeoutMillis) {
        if (jobId == null || jobId.isBlank()) {
            return new SyncWaitOutcome.TimedOut(null);
        }
        long deadlineNanos = System.nanoTime()
                + TimeUnit.MILLISECONDS.toNanos(Math.max(1L, timeoutMillis));
        try {
            while (true) {
                SyncWaitOutcome outcome = resolveSyncOutcome(get(jobId));
                if (outcome != null) {
                    return outcome;
                }
                long remainingNanos = deadlineNanos - System.nanoTime();
                if (remainingNanos <= 0) {
                    return handleSyncTimeout(jobId);
                }
                CompletableFuture<Void> future = new CompletableFuture<>();
                waiters.compute(jobId, (key, list) -> {
                    List<CompletableFuture<Void>> next =
                            list == null ? new CopyOnWriteArrayList<>() : list;
                    next.add(future);
                    return next;
                });
                try {
                    // Re-check after registering to close the race with a concurrent transition.
                    SyncWaitOutcome afterRegister = resolveSyncOutcome(get(jobId));
                    if (afterRegister != null) {
                        return afterRegister;
                    }
                    long waitNanos = Math.min(remainingNanos,
                            TimeUnit.MILLISECONDS.toNanos(SYNC_POLL_INTERVAL_MS));
                    try {
                        future.get(waitNanos, TimeUnit.NANOSECONDS);
                    } catch (TimeoutException ignored) {
                        // Polling fallback; the next loop re-reads the authoritative DB state.
                    }
                } finally {
                    waiters.computeIfPresent(jobId, (key, list) -> {
                        list.remove(future);
                        return list.isEmpty() ? null : list;
                    });
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return handleSyncTimeout(jobId);
        } catch (ExecutionException | CancellationException e) {
            return handleSyncTimeout(jobId);
        }
    }

    /**
     * Timeout path: atomically cancel only when the job is still RUNNING + SYNC. If a concurrent
     * detach already moved it to BACKGROUND, return Detached and never cancel the background task.
     */
    private SyncWaitOutcome handleSyncTimeout(String jobId) {
        BackgroundJobVO current = get(jobId);
        if (current == null) {
            return new SyncWaitOutcome.TimedOut(null);
        }
        if (BackgroundJobConstants.DELIVERY_MODE_BACKGROUND.equals(current.getDeliveryMode())) {
            return new SyncWaitOutcome.Detached(current);
        }
        if (isTerminal(current)) {
            return new SyncWaitOutcome.Terminal(current);
        }
        LocalDateTime now = LocalDateTime.now();
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, jobId)
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .eq(AgentBackgroundJob::getDeliveryMode, BackgroundJobConstants.DELIVERY_MODE_SYNC)
                .set(AgentBackgroundJob::getStatus, BackgroundJobStatus.CANCELLED.name())
                .set(AgentBackgroundJob::getFinishedAt, now)
                .set(AgentBackgroundJob::getCancelRequestedAt, now)
                .set(AgentBackgroundJob::getResultSummary, BackgroundJobConstants.TOOL_TIMEOUT_MESSAGE)
                .set(AgentBackgroundJob::getErrorCode, BackgroundJobConstants.TOOL_TIMEOUT_CODE)
                .set(AgentBackgroundJob::getErrorMessage, BackgroundJobConstants.TOOL_TIMEOUT_MESSAGE));
        if (updated == 0) {
            BackgroundJobVO latest = get(jobId);
            if (latest == null) {
                return new SyncWaitOutcome.TimedOut(null);
            }
            if (BackgroundJobConstants.DELIVERY_MODE_BACKGROUND.equals(latest.getDeliveryMode())) {
                return new SyncWaitOutcome.Detached(latest);
            }
            if (isTerminal(latest)) {
                return new SyncWaitOutcome.Terminal(latest);
            }
            return new SyncWaitOutcome.TimedOut(latest);
        }
        eventPublisher.publishEvent(new BackgroundJobCancelledEvent(
                current.getJobId(), current.getSessionId(), current.getRunId(), current.getCallId(),
                current.getToolName(), current.getConnectionId(), current.getChannel(), true));
        return new SyncWaitOutcome.TimedOut(get(jobId));
    }

    private final String instanceId = UUID.randomUUID().toString();
    private final ScheduledExecutorService heartbeatExecutor =
            Executors.newSingleThreadScheduledExecutor(r -> {
                Thread t = new Thread(r, "background-job-heartbeat");
                t.setDaemon(true);
                return t;
            });

    @PostConstruct
    public void registerInstance() {
        publishHeartbeat();
        heartbeatExecutor.scheduleAtFixedRate(this::publishHeartbeat, INSTANCE_HEARTBEAT_SECONDS,
                INSTANCE_HEARTBEAT_SECONDS, TimeUnit.SECONDS);
    }

    @PreDestroy
    public void unregisterInstance() {
        heartbeatExecutor.shutdownNow();
        try {
            aliveBucket(instanceId).delete();
        } catch (Exception ignored) {
            // best-effort cleanup; the TTL handles crashes
        }
    }

    private void publishHeartbeat() {
        try {
            RBucket<String> bucket = aliveBucket(instanceId);
            bucket.set("alive");
            bucket.expire(Duration.ofSeconds(INSTANCE_ALIVE_TTL_SECONDS));
        } catch (Exception e) {
            log.warn("Background job instance heartbeat failed: {}", e.getMessage());
        }
    }

    private RBucket<String> aliveBucket(String id) {
        return redissonClient.getBucket(DistributedRuntimeConstants.instanceAliveKey(id));
    }

    private boolean isInstanceAlive(String owner) {
        if (owner == null || owner.isBlank()) {
            return false;
        }
        try {
            return aliveBucket(owner).isExists();
        } catch (Exception e) {
            // Redis unavailable: do not mass-interrupt running jobs; deadlines still settle them.
            return true;
        }
    }

    @Override
    @Transactional
    public BackgroundJobVO start(BackgroundJobStartCommand command) {
        if (command == null || command.getSessionId() == null || command.getRunId() == null
                || command.getCallId() == null || command.getToolName() == null) {
            throw new IllegalArgumentException("background job start requires session/run/call/tool");
        }
        String jobId = command.getJobId() != null && !command.getJobId().isBlank()
                ? command.getJobId() : UUID.randomUUID().toString();
        LocalDateTime now = LocalDateTime.now();
        long timeoutSeconds = command.getTimeoutSeconds() == null || command.getTimeoutSeconds() <= 0
                ? BackgroundJobConstants.DEFAULT_TIMEOUT_SECONDS : command.getTimeoutSeconds();
        String deliveryMode = command.getDeliveryMode() == null || command.getDeliveryMode().isBlank()
                ? BackgroundJobConstants.DELIVERY_MODE_BACKGROUND : command.getDeliveryMode();
        boolean backgroundMode = BackgroundJobConstants.DELIVERY_MODE_BACKGROUND.equals(deliveryMode);
        long deadlineSeconds = backgroundMode
                ? Math.max(timeoutSeconds, BackgroundJobConstants.DETACHED_BACKGROUND_TIMEOUT_SECONDS)
                : timeoutSeconds;
        AgentBackgroundJob job = new AgentBackgroundJob();
        job.setJobId(jobId);
        job.setSessionId(command.getSessionId());
        job.setRunId(command.getRunId());
        job.setCallId(command.getCallId());
        job.setToolName(command.getToolName());
        job.setDisplayNameCn(command.getDisplayNameCn() != null
                ? command.getDisplayNameCn() : command.getToolName());
        job.setDisplayNameEn(command.getDisplayNameEn() != null
                ? command.getDisplayNameEn() : command.getToolName());
        job.setChannel(command.getChannel() != null ? command.getChannel() : "UNKNOWN");
        job.setConnectionId(command.getConnectionId());
        job.setDeviceId(command.getDeviceId());
        job.setToolId(command.getToolId());
        job.setArgumentsJson(command.getArgumentsJson());
        job.setRecoveryJson(command.getRecoveryJson());
        job.setStatus(BackgroundJobStatus.RUNNING.name());
        job.setDeliveryMode(deliveryMode);
        job.setStartedAt(now);
        job.setDeadlineAt(now.plusSeconds(deadlineSeconds));
        job.setOwnerInstance(instanceId);
        job.setAttempts(0);
        jobMapper.insert(job);

        if (backgroundMode) {
            String title = job.getDisplayNameCn() != null ? job.getDisplayNameCn() : job.getToolName();
            timelineSpi.recordBackgroundJob(command.getSessionId(), command.getRunId(),
                    TimelineState.RUNNING.getCode(), job.getChannel(), title, null, jobId);
            publishJobEvent(job);
        }
        log.info("Callback tool job started: jobId={} mode={} sessionId={} runId={} tool={} channel={} timeout={}s",
                jobId, deliveryMode, command.getSessionId(), command.getRunId(), command.getToolName(),
                job.getChannel(), timeoutSeconds);
        return toVO(job);
    }

    @Override
    @Transactional
    public boolean settle(BackgroundJobResult result) {
        if (result == null || result.getJobId() == null || result.getJobId().isBlank()) {
            return false;
        }
        AgentBackgroundJob job = selectByJobIdForUpdate(result.getJobId());
        if (job == null || !BackgroundJobStatus.RUNNING.name().equals(job.getStatus())) {
            return false;
        }
        String status = normalizeStatus(result.getStatus());
        if (status == null) {
            status = BackgroundJobStatus.FAILED.name();
        }
        LocalDateTime finished = LocalDateTime.now();
        boolean backgroundMode = !BackgroundJobConstants.DELIVERY_MODE_SYNC.equals(job.getDeliveryMode());
        String notificationId = backgroundMode && notifies(status) ? UUID.randomUUID().toString() : null;
        String normalizedResultJson = toolResultImageNormalizer == null
                ? result.getResultJson()
                : toolResultImageNormalizer.normalize(result.getResultJson());
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, job.getJobId())
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .set(AgentBackgroundJob::getStatus, status)
                .set(normalizedResultJson != null, AgentBackgroundJob::getResultJson, normalizedResultJson)
                .set(result.getResultSummary() != null, AgentBackgroundJob::getResultSummary, result.getResultSummary())
                .set(result.getErrorCode() != null, AgentBackgroundJob::getErrorCode, result.getErrorCode())
                .set(result.getErrorMessage() != null, AgentBackgroundJob::getErrorMessage, result.getErrorMessage())
                .set(result.getLastError() != null, AgentBackgroundJob::getLastError, result.getLastError())
                .set(AgentBackgroundJob::getFinishedAt, finished)
                .set(notificationId != null, AgentBackgroundJob::getNotificationId, notificationId));
        if (updated == 0) {
            return false;
        }
        job.setStatus(status);
        job.setResultJson(normalizedResultJson);
        job.setResultSummary(result.getResultSummary());
        job.setErrorCode(result.getErrorCode());
        job.setErrorMessage(result.getErrorMessage());
        job.setFinishedAt(finished);
        job.setNotificationId(notificationId);
        if (backgroundMode) {
            timelineSpi.updateBackgroundJob(job.getSessionId(), job.getJobId(),
                    timelineState(status), status, timestampTitle(job));
            publishJobEvent(job);
            if (notificationId != null) {
                insertBackgroundNotification(job, notificationId);
            }
        }
        BackgroundJobSettledMessage message = new BackgroundJobSettledMessage(
                job.getJobId(), job.getSessionId(), notificationId, status);
        afterCommit(() -> {
            wakeWaiters(job.getJobId());
            publishSettledMessage(message);
        });
        log.info("Callback tool job settled: jobId={} mode={} status={} notificationId={}",
                job.getJobId(), job.getDeliveryMode(), status, notificationId);
        return true;
    }

    @Override
    @Transactional
    public BackgroundJobVO detachToBackground(Long sessionId, Long toolCallRecordId, String operator) {
        if (sessionId == null || toolCallRecordId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "sessionId and toolCallRecordId are required");
        }
        AgentToolCallRecordVO record = toolCallRecordSpi.getById(toolCallRecordId);
        if (record == null || !sessionId.equals(record.getSessionId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "Tool call not found");
        }
        AgentBackgroundJob job = selectByRunAndCallId(record.getRunId(), record.getCallId(), true);
        if (job == null || !sessionId.equals(job.getSessionId())) {
            throw new BizException(CommonErrorCode.CONFLICT, "Tool is not running with a background job");
        }
        return detachLocked(job, toolCallRecordId, operator);
    }

    @Override
    @Transactional
    public List<BackgroundJobVO> detachAllForeground(Long sessionId, String operator) {
        if (sessionId == null) {
            return List.of();
        }
        List<AgentBackgroundJob> jobs = jobMapper.selectList(new LambdaQueryWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getSessionId, sessionId)
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .eq(AgentBackgroundJob::getDeliveryMode, BackgroundJobConstants.DELIVERY_MODE_SYNC)
                .orderByAsc(AgentBackgroundJob::getId));
        List<BackgroundJobVO> converted = new ArrayList<>();
        for (AgentBackgroundJob candidate : jobs) {
            AgentBackgroundJob locked = selectByJobIdForUpdate(candidate.getJobId());
            if (locked == null
                    || !BackgroundJobStatus.RUNNING.name().equals(locked.getStatus())
                    || !BackgroundJobConstants.DELIVERY_MODE_SYNC.equals(locked.getDeliveryMode())) {
                continue;
            }
            AgentToolCallRecordVO record = toolCallRecordSpi.getByRunAndCallId(
                    locked.getRunId(), locked.getCallId());
            Long recordId = record != null ? record.getId() : null;
            converted.add(detachLocked(locked, recordId, operator));
        }
        return converted;
    }

    @Override
    @Transactional
    public BackgroundJobVO promoteToBackground(String jobId) {
        if (jobId == null || jobId.isBlank()) {
            return null;
        }
        AgentBackgroundJob job = selectByJobIdForUpdate(jobId);
        if (job == null) {
            return null;
        }
        if (BackgroundJobConstants.DELIVERY_MODE_BACKGROUND.equals(job.getDeliveryMode())) {
            return toVO(job);
        }
        if (!BackgroundJobStatus.RUNNING.name().equals(job.getStatus())) {
            return toVO(job);
        }
        AgentToolCallRecordVO record = toolCallRecordSpi.getByRunAndCallId(job.getRunId(), job.getCallId());
        Long toolCallRecordId = record != null ? record.getId() : null;
        return promoteLocked(job, toolCallRecordId, EXECUTOR_PROMOTE_OPERATOR, false);
    }

    private BackgroundJobVO detachLocked(AgentBackgroundJob job, Long toolCallRecordId, String operator) {
        if (BackgroundJobConstants.DELIVERY_MODE_BACKGROUND.equals(job.getDeliveryMode())) {
            return toVO(job);
        }
        if (!BackgroundJobStatus.RUNNING.name().equals(job.getStatus())) {
            throw new BizException(CommonErrorCode.CONFLICT, "Tool call is no longer running");
        }
        return promoteLocked(job, toolCallRecordId, operator, true);
    }

    private BackgroundJobVO promoteLocked(AgentBackgroundJob job, Long toolCallRecordId, String operator,
                                          boolean notifyDevice) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime backgroundDeadline = now.plusSeconds(
                BackgroundJobConstants.DETACHED_BACKGROUND_TIMEOUT_SECONDS);
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, job.getJobId())
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .eq(AgentBackgroundJob::getDeliveryMode, BackgroundJobConstants.DELIVERY_MODE_SYNC)
                .set(AgentBackgroundJob::getDeliveryMode, BackgroundJobConstants.DELIVERY_MODE_BACKGROUND)
                .set(AgentBackgroundJob::getBackgroundedAt, now)
                .set(AgentBackgroundJob::getDeadlineAt, backgroundDeadline)
                .set(AgentBackgroundJob::getUpdatedBy, operator != null ? operator : ""));
        if (updated == 0) {
            AgentBackgroundJob latest = selectByJobId(job.getJobId());
            if (latest != null && BackgroundJobConstants.DELIVERY_MODE_BACKGROUND.equals(latest.getDeliveryMode())) {
                return toVO(latest);
            }
            if (!notifyDevice) {
                return latest == null ? null : toVO(latest);
            }
            throw new BizException(CommonErrorCode.CONFLICT, "Tool call is no longer running");
        }
        job.setDeliveryMode(BackgroundJobConstants.DELIVERY_MODE_BACKGROUND);
        job.setBackgroundedAt(now);
        job.setDeadlineAt(backgroundDeadline);
        if (toolCallRecordId != null) {
            toolCallRecordSpi.markBackgroundTask(toolCallRecordId);
        }
        timelineSpi.promoteToolRowToBackgroundJob(job.getSessionId(), job.getRunId(), toolCallRecordId,
                job.getJobId(), TimelineState.RUNNING.getCode(), job.getChannel(), timestampTitle(job));
        publishJobEvent(job);
        BackgroundJobDetachedEvent jobDetachedEvent = notifyDevice
                ? new BackgroundJobDetachedEvent(
                        job.getJobId(), job.getSessionId(), job.getRunId(), job.getCallId(),
                        job.getToolName(), job.getConnectionId(), job.getChannel())
                : null;
        BackgroundJobDetachedMessage detachedMessage =
                new BackgroundJobDetachedMessage(job.getJobId(), job.getSessionId());
        afterCommit(() -> {
            wakeWaiters(job.getJobId());
            publishDetachedMessage(detachedMessage);
            if (jobDetachedEvent != null) {
                eventPublisher.publishEvent(jobDetachedEvent);
            }
        });
        log.info("Callback tool job moved to background: jobId={} sessionId={} toolCallRecordId={} operator={} notifyDevice={}",
                job.getJobId(), job.getSessionId(), toolCallRecordId, operator, notifyDevice);
        return toVO(job);
    }

    @Override
    @Transactional
    public BackgroundJobVO cancel(String jobId, String operator) {
        return cancelInternal(jobId, operator, false);
    }

    @Override
    @Transactional
    public BackgroundJobVO cancelQuiet(String jobId, String operator) {
        return cancelInternal(jobId, operator, true);
    }

    private BackgroundJobVO cancelInternal(String jobId, String operator, boolean quiet) {
        AgentBackgroundJob job = selectByJobIdForUpdate(jobId);
        if (job == null) {
            return null;
        }
        if (BackgroundJobStatus.isTerminalCode(job.getStatus())) {
            return toVO(job);
        }
        LocalDateTime now = LocalDateTime.now();
        boolean backgroundMode = !BackgroundJobConstants.DELIVERY_MODE_SYNC.equals(job.getDeliveryMode());
        boolean notify = backgroundMode && !quiet && notifies(BackgroundJobStatus.CANCELLED.name());
        String notificationId = notify ? UUID.randomUUID().toString() : null;
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, jobId)
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .set(AgentBackgroundJob::getStatus, BackgroundJobStatus.CANCELLED.name())
                .set(AgentBackgroundJob::getFinishedAt, now)
                .set(AgentBackgroundJob::getCancelRequestedAt, now)
                .set(AgentBackgroundJob::getResultSummary, BackgroundJobConstants.CANCELLED_MESSAGE)
                .set(AgentBackgroundJob::getErrorCode, BackgroundJobConstants.CANCELLED_CODE)
                .set(AgentBackgroundJob::getErrorMessage, BackgroundJobConstants.CANCELLED_MESSAGE)
                .set(notificationId != null, AgentBackgroundJob::getNotificationId, notificationId)
                .set(AgentBackgroundJob::getUpdatedBy, operator != null ? operator : ""));
        if (updated == 0) {
            return toVO(selectByJobId(jobId));
        }
        job.setStatus(BackgroundJobStatus.CANCELLED.name());
        job.setFinishedAt(now);
        job.setCancelRequestedAt(now);
        job.setResultSummary(BackgroundJobConstants.CANCELLED_MESSAGE);
        job.setErrorCode(BackgroundJobConstants.CANCELLED_CODE);
        job.setErrorMessage(BackgroundJobConstants.CANCELLED_MESSAGE);
        job.setNotificationId(notificationId);
        if (backgroundMode) {
            timelineSpi.updateBackgroundJob(job.getSessionId(), job.getJobId(),
                    TimelineState.CANCELLED.getCode(), BackgroundJobStatus.CANCELLED.name(), timestampTitle(job));
            publishJobEvent(job);
            if (notificationId != null) {
                insertBackgroundNotification(job, notificationId);
            }
        }
        BackgroundJobSettledMessage cancelMessage = new BackgroundJobSettledMessage(
                job.getJobId(), job.getSessionId(), notificationId, BackgroundJobStatus.CANCELLED.name());
        BackgroundJobCancelledEvent cancelEvent = new BackgroundJobCancelledEvent(
                job.getJobId(), job.getSessionId(), job.getRunId(), job.getCallId(), job.getToolName(),
                job.getConnectionId(), job.getChannel(), quiet);
        afterCommit(() -> {
            wakeWaiters(job.getJobId());
            publishSettledMessage(cancelMessage);
            eventPublisher.publishEvent(cancelEvent);
        });
        return toVO(job);
    }

    @Override
    public BackgroundJobVO get(String jobId) {
        return toVO(selectByJobId(jobId));
    }

    @Override
    public BackgroundJobVO getBySessionAndJobId(Long sessionId, String jobId) {
        if (sessionId == null || jobId == null) {
            return null;
        }
        AgentBackgroundJob job = jobMapper.selectOne(new LambdaQueryWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getSessionId, sessionId)
                .eq(AgentBackgroundJob::getJobId, jobId)
                .last("LIMIT 1"));
        return toVO(job);
    }

    @Override
    public List<BackgroundJobVO> listRunningBySession(Long sessionId) {
        if (sessionId == null) {
            return List.of();
        }
        return jobMapper.selectList(new LambdaQueryWrapper<AgentBackgroundJob>()
                        .eq(AgentBackgroundJob::getSessionId, sessionId)
                        .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                        .orderByDesc(AgentBackgroundJob::getId))
                .stream().map(this::toVO).toList();
    }

    @Override
    public List<BackgroundJobVO> listRunningForegroundBySession(Long sessionId) {
        if (sessionId == null) {
            return List.of();
        }
        return jobMapper.selectList(new LambdaQueryWrapper<AgentBackgroundJob>()
                        .eq(AgentBackgroundJob::getSessionId, sessionId)
                        .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                        .eq(AgentBackgroundJob::getDeliveryMode, BackgroundJobConstants.DELIVERY_MODE_SYNC)
                        .orderByAsc(AgentBackgroundJob::getId))
                .stream().map(this::toVO).toList();
    }

    @Override
    @Transactional
    public void reconcileSession(Long sessionId) {
        if (sessionId == null) {
            return;
        }
        List<AgentBackgroundJob> running = jobMapper.selectList(new LambdaQueryWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getSessionId, sessionId)
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name()));
        LocalDateTime now = LocalDateTime.now();
        for (AgentBackgroundJob job : running) {
            if (!isInstanceAlive(job.getOwnerInstance())) {
                markInterrupted(job, now);
            } else if (job.getDeadlineAt() != null && job.getDeadlineAt().isBefore(now)) {
                boolean settled = settle(BackgroundJobResult.builder()
                        .jobId(job.getJobId())
                        .status(BackgroundJobStatus.TIMED_OUT.name())
                        .errorCode(BackgroundJobConstants.TIMEOUT_CODE)
                        .errorMessage(BackgroundJobConstants.TIMEOUT_MESSAGE)
                        .resultSummary(BackgroundJobConstants.TIMEOUT_MESSAGE)
                        .build());
                if (settled) {
                    publishCancelledEvent(job, true);
                }
            }
        }
    }

    @Override
    @Transactional
    public int sweepExpired(int limit) {
        int size = Math.max(1, limit);
        List<AgentBackgroundJob> due = jobMapper.selectList(new LambdaQueryWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .isNotNull(AgentBackgroundJob::getDeadlineAt)
                .le(AgentBackgroundJob::getDeadlineAt, LocalDateTime.now())
                .orderByAsc(AgentBackgroundJob::getDeadlineAt)
                .last("LIMIT " + size));
        int changed = 0;
        for (AgentBackgroundJob job : due) {
            if (!isInstanceAlive(job.getOwnerInstance())) {
                if (markInterrupted(job, LocalDateTime.now())) {
                    changed++;
                }
            } else {
                boolean settled = settle(BackgroundJobResult.builder()
                        .jobId(job.getJobId())
                        .status(BackgroundJobStatus.TIMED_OUT.name())
                        .errorCode(BackgroundJobConstants.TIMEOUT_CODE)
                        .errorMessage(BackgroundJobConstants.TIMEOUT_MESSAGE)
                        .resultSummary(BackgroundJobConstants.TIMEOUT_MESSAGE)
                        .build());
                if (settled) {
                    publishCancelledEvent(job, true);
                    changed++;
                }
            }
        }
        return changed;
    }

    private boolean markInterrupted(AgentBackgroundJob job, LocalDateTime now) {
        AgentBackgroundJob locked = selectByJobIdForUpdate(job.getJobId());
        if (locked == null || !BackgroundJobStatus.RUNNING.name().equals(locked.getStatus())) {
            return false;
        }
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, locked.getJobId())
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .set(AgentBackgroundJob::getStatus, BackgroundJobStatus.INTERRUPTED.name())
                .set(AgentBackgroundJob::getFinishedAt, now)
                .set(AgentBackgroundJob::getErrorCode, BackgroundJobConstants.INTERRUPTED_CODE)
                .set(AgentBackgroundJob::getErrorMessage, BackgroundJobConstants.INTERRUPTED_MESSAGE)
                .set(AgentBackgroundJob::getResultSummary, BackgroundJobConstants.INTERRUPTED_MESSAGE));
        if (updated == 0) {
            return false;
        }
        locked.setStatus(BackgroundJobStatus.INTERRUPTED.name());
        locked.setFinishedAt(now);
        locked.setErrorCode(BackgroundJobConstants.INTERRUPTED_CODE);
        locked.setErrorMessage(BackgroundJobConstants.INTERRUPTED_MESSAGE);
        locked.setResultSummary(BackgroundJobConstants.INTERRUPTED_MESSAGE);
        boolean backgroundMode = !BackgroundJobConstants.DELIVERY_MODE_SYNC.equals(locked.getDeliveryMode());
        if (backgroundMode) {
            timelineSpi.updateBackgroundJob(locked.getSessionId(), locked.getJobId(),
                    TimelineState.FAILED.getCode(), BackgroundJobStatus.INTERRUPTED.name(), timestampTitle(locked));
            publishJobEvent(locked);
        }
        publishCancelledEvent(locked, true);
        BackgroundJobSettledMessage interruptedMessage = new BackgroundJobSettledMessage(
                locked.getJobId(), locked.getSessionId(), null, BackgroundJobStatus.INTERRUPTED.name());
        afterCommit(() -> {
            wakeWaiters(locked.getJobId());
            publishSettledMessage(interruptedMessage);
        });
        return true;
    }

    @Override
    public List<SessionNotificationVO> listPendingNotifications(Long sessionId, int limit) {
        if (sessionId == null) {
            return List.of();
        }
        int size = Math.max(1, limit);
        return notificationMapper.selectList(new LambdaQueryWrapper<AgentSessionNotification>()
                        .eq(AgentSessionNotification::getSessionId, sessionId)
                        .eq(AgentSessionNotification::getStatus, BackgroundNotificationStatus.PENDING.name())
                        .orderByAsc(AgentSessionNotification::getId)
                        .last("LIMIT " + size))
                .stream().map(row -> toNotificationVO(row)).toList();
    }

    @Override
    public SessionNotificationVO claimNotification(String notificationId) {
        if (notificationId == null || notificationId.isBlank()) {
            return null;
        }
        int updated = notificationMapper.update(null, new LambdaUpdateWrapper<AgentSessionNotification>()
                .eq(AgentSessionNotification::getNotificationId, notificationId)
                .eq(AgentSessionNotification::getStatus, BackgroundNotificationStatus.PENDING.name())
                .set(AgentSessionNotification::getStatus, BackgroundNotificationStatus.DISPATCHED.name()));
        if (updated == 0) {
            return null;
        }
        AgentSessionNotification row = notificationMapper.selectOne(
                new LambdaQueryWrapper<AgentSessionNotification>()
                        .eq(AgentSessionNotification::getNotificationId, notificationId)
                        .last("LIMIT 1"));
        return toNotificationVO(row);
    }

    @Override
    public void markNotificationDelivered(String notificationId) {
        if (notificationId == null) {
            return;
        }
        notificationMapper.update(null, new LambdaUpdateWrapper<AgentSessionNotification>()
                .eq(AgentSessionNotification::getNotificationId, notificationId)
                .set(AgentSessionNotification::getStatus, BackgroundNotificationStatus.DELIVERED.name())
                .set(AgentSessionNotification::getDeliveredAt, LocalDateTime.now()));
    }

    @Override
    public void requeueNotification(String notificationId) {
        if (notificationId == null) {
            return;
        }
        notificationMapper.update(null, new LambdaUpdateWrapper<AgentSessionNotification>()
                .eq(AgentSessionNotification::getNotificationId, notificationId)
                .eq(AgentSessionNotification::getStatus, BackgroundNotificationStatus.DISPATCHED.name())
                .set(AgentSessionNotification::getStatus, BackgroundNotificationStatus.PENDING.name()));
    }

    private AgentBackgroundJob selectByJobId(String jobId) {
        if (jobId == null || jobId.isBlank()) {
            return null;
        }
        return jobMapper.selectOne(new LambdaQueryWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, jobId)
                .last("LIMIT 1"));
    }

    private AgentBackgroundJob selectByJobIdForUpdate(String jobId) {
        if (jobId == null || jobId.isBlank()) {
            return null;
        }
        return jobMapper.selectOne(new LambdaQueryWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, jobId)
                .last("LIMIT 1 FOR UPDATE"));
    }

    private AgentBackgroundJob selectByRunAndCallId(Long runId, String callId, boolean forUpdate) {
        if (runId == null || callId == null || callId.isBlank()) {
            return null;
        }
        return jobMapper.selectOne(new LambdaQueryWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getRunId, runId)
                .eq(AgentBackgroundJob::getCallId, callId)
                .orderByDesc(AgentBackgroundJob::getId)
                .last(forUpdate ? "LIMIT 1 FOR UPDATE" : "LIMIT 1"));
    }

    private void insertBackgroundNotification(AgentBackgroundJob job, String notificationId) {
        AgentSessionNotification notification = new AgentSessionNotification();
        notification.setNotificationId(notificationId);
        notification.setTenantId(job.getTenantId() != null ? job.getTenantId() : 0L);
        notification.setSessionId(job.getSessionId());
        notification.setSourceType(BackgroundJobConstants.SOURCE_TYPE_BACKGROUND_JOB);
        notification.setSourceId(job.getJobId());
        notification.setPayloadJson(notificationPayload(job));
        notification.setStatus(BackgroundNotificationStatus.PENDING.name());
        notificationMapper.insert(notification);
    }

    private static String timestampTitle(AgentBackgroundJob job) {
        return job.getDisplayNameCn() != null ? job.getDisplayNameCn() : job.getToolName();
    }

    private static String normalizeStatus(String status) {
        if (status == null || status.isBlank()) {
            return BackgroundJobStatus.FAILED.name();
        }
        try {
            BackgroundJobStatus value = BackgroundJobStatus.valueOf(status.trim().toUpperCase());
            return value == BackgroundJobStatus.RUNNING ? BackgroundJobStatus.FAILED.name() : value.name();
        } catch (IllegalArgumentException e) {
            return BackgroundJobStatus.FAILED.name();
        }
    }

    private static boolean notifies(String status) {
        BackgroundJobStatus value = BackgroundJobStatus.valueOf(status);
        return value.notifiesModel();
    }

    private static String timelineState(String status) {
        return switch (BackgroundJobStatus.valueOf(status)) {
            case RUNNING -> TimelineState.RUNNING.getCode();
            case SUCCEEDED -> TimelineState.SUCCEEDED.getCode();
            case CANCELLED -> TimelineState.CANCELLED.getCode();
            case FAILED, TIMED_OUT, INTERRUPTED -> TimelineState.FAILED.getCode();
        };
    }

    private String notificationPayload(AgentBackgroundJob job) {
        BackgroundJobNotificationPayload payload = BackgroundJobNotificationPayload.builder()
                .jobId(job.getJobId())
                .sessionId(job.getSessionId())
                .runId(job.getRunId())
                .callId(job.getCallId())
                .toolName(job.getToolName())
                .displayNameCn(job.getDisplayNameCn())
                .displayNameEn(job.getDisplayNameEn())
                .status(job.getStatus())
                .resultSummary(job.getResultSummary())
                .resultJson(job.getResultJson())
                .errorCode(job.getErrorCode())
                .errorMessage(job.getErrorMessage())
                .startedAt(toEpochMillis(job.getStartedAt()))
                .finishedAt(toEpochMillis(job.getFinishedAt()))
                .build();
        return JsonUtils.toJson(payload);
    }

    private void publishJobEvent(AgentBackgroundJob job) {
        RuntimeEventDataVO data = RuntimeEventDataVO.builder()
                .sessionId(job.getSessionId())
                .runId(job.getRunId())
                .toolName(job.getToolName())
                .displayNameCn(job.getDisplayNameCn())
                .displayNameEn(job.getDisplayNameEn())
                .jobId(job.getJobId())
                .jobStatus(job.getStatus())
                .callId(job.getCallId())
                .errorCode(job.getErrorCode())
                .errorMessage(job.getErrorMessage())
                .artifact(job.getResultSummary())
                .jobStartedAt(toEpochMillis(job.getStartedAt()))
                .jobFinishedAt(toEpochMillis(job.getFinishedAt()))
                .jobCanStop(BackgroundJobStatus.RUNNING.name().equals(job.getStatus()))
                .publishId("background-job-" + job.getJobId())
                .build();
        Runnable publish = () -> eventPublisher.publishEvent(
                new RuntimeEventVO(BackgroundJobEventType.BACKGROUND_JOB_UPDATED, data));
        afterCommitOrNow(publish);
    }

    private void publishSettledMessage(BackgroundJobSettledMessage message) {
        try {
            RTopic topic = eventBusRedissonClient.getTopic(
                    DistributedRuntimeConstants.TOPIC_BACKGROUND_JOB_SETTLED,
                    eventBusRedissonClient.getConfig().getCodec());
            topic.publish(message);
        } catch (Exception e) {
            log.warn("Background job settled message publish failed: jobId={} error={}",
                    message.getJobId(), e.getMessage());
        }
    }

    private void publishCancelledEvent(AgentBackgroundJob job, boolean quiet) {
        if (job == null || job.getJobId() == null || job.getJobId().isBlank()) {
            return;
        }
        BackgroundJobCancelledEvent event = new BackgroundJobCancelledEvent(
                job.getJobId(), job.getSessionId(), job.getRunId(), job.getCallId(), job.getToolName(),
                job.getConnectionId(), job.getChannel(), quiet);
        afterCommitOrNow(() -> eventPublisher.publishEvent(event));
    }

    private void publishDetachedMessage(BackgroundJobDetachedMessage message) {
        try {
            RTopic topic = eventBusRedissonClient.getTopic(
                    DistributedRuntimeConstants.TOPIC_BACKGROUND_JOB_DETACHED,
                    eventBusRedissonClient.getConfig().getCodec());
            topic.publish(message);
        } catch (Exception e) {
            log.warn("Background job detached message publish failed: jobId={} error={}",
                    message.getJobId(), e.getMessage());
        }
    }

    private static Long toEpochMillis(LocalDateTime time) {
        return time == null ? null : time.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }

    private BackgroundJobVO toVO(AgentBackgroundJob job) {
        if (job == null) {
            return null;
        }
        BackgroundJobVO vo = new BackgroundJobVO();
        vo.setJobId(job.getJobId());
        vo.setSessionId(job.getSessionId());
        vo.setRunId(job.getRunId());
        vo.setCallId(job.getCallId());
        vo.setToolName(job.getToolName());
        vo.setDisplayNameCn(job.getDisplayNameCn());
        vo.setDisplayNameEn(job.getDisplayNameEn());
        vo.setChannel(job.getChannel());
        vo.setConnectionId(job.getConnectionId());
        vo.setDeviceId(job.getDeviceId());
        vo.setToolId(job.getToolId());
        vo.setStatus(job.getStatus());
        vo.setDeliveryMode(job.getDeliveryMode());
        vo.setBackgroundedAt(job.getBackgroundedAt() != null ? job.getBackgroundedAt().toString() : null);
        vo.setArgumentsJson(job.getArgumentsJson());
        vo.setRecoveryJson(job.getRecoveryJson());
        vo.setResultJson(job.getResultJson());
        vo.setResultSummary(job.getResultSummary());
        vo.setErrorCode(job.getErrorCode());
        vo.setErrorMessage(job.getErrorMessage());
        vo.setDeadlineAt(job.getDeadlineAt() != null ? job.getDeadlineAt().toString() : null);
        if (job.getStartedAt() != null && job.getDeadlineAt() != null) {
            vo.setTimeoutSeconds(Duration.between(job.getStartedAt(), job.getDeadlineAt()).getSeconds());
        }
        vo.setStartedAt(job.getStartedAt() != null ? job.getStartedAt().toString() : null);
        vo.setStartedAtMs(toEpochMillis(job.getStartedAt()));
        vo.setFinishedAt(job.getFinishedAt() != null ? job.getFinishedAt().toString() : null);
        vo.setFinishedAtMs(toEpochMillis(job.getFinishedAt()));
        vo.setCreatedAt(job.getCreatedAt() != null ? job.getCreatedAt().toString() : null);
        vo.setCanStop(BackgroundJobStatus.RUNNING.name().equals(job.getStatus()));
        return vo;
    }

    private static SessionNotificationVO toNotificationVO(AgentSessionNotification row) {
        if (row == null) {
            return null;
        }
        SessionNotificationVO vo = new SessionNotificationVO();
        vo.setNotificationId(row.getNotificationId());
        vo.setSessionId(row.getSessionId());
        vo.setSourceType(row.getSourceType());
        vo.setSourceId(row.getSourceId());
        vo.setPayloadJson(row.getPayloadJson());
        vo.setStatus(row.getStatus());
        return vo;
    }

    private static void afterCommit(Runnable action) {
        afterCommitOrNow(action);
    }

    private static void afterCommitOrNow(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
