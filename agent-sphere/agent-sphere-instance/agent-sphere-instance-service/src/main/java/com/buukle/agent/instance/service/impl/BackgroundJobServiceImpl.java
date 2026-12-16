package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.constant.BackgroundJobConstants;
import com.buukle.agent.common.eventbus.BackgroundJobSettledMessage;
import com.buukle.agent.common.eventbus.DistributedRuntimeConstants;
import com.buukle.agent.instance.domain.AgentBackgroundJob;
import com.buukle.agent.instance.domain.AgentPendingWait;
import com.buukle.agent.instance.domain.AgentSessionNotification;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobNotificationPayload;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobResult;
import com.buukle.agent.instance.dtvo.dto.BackgroundJobStartCommand;
import com.buukle.agent.instance.dtvo.enums.BackgroundJobStatus;
import com.buukle.agent.instance.dtvo.enums.BackgroundNotificationStatus;
import com.buukle.agent.instance.dtvo.enums.TimelineState;
import com.buukle.agent.instance.dtvo.vo.AgentToolCallRecordVO;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.dtvo.vo.SessionNotificationVO;
import com.buukle.agent.instance.repository.AgentBackgroundJobMapper;
import com.buukle.agent.instance.repository.AgentPendingWaitMapper;
import com.buukle.agent.instance.repository.AgentSessionNotificationMapper;
import com.buukle.agent.instance.spi.AgentTimelineSpi;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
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
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
public class BackgroundJobServiceImpl implements BackgroundJobSpi {

    private static final long INSTANCE_ALIVE_TTL_SECONDS = 30;
    private static final long INSTANCE_HEARTBEAT_SECONDS = 10;

    private final AgentBackgroundJobMapper jobMapper;
    private final AgentPendingWaitMapper pendingWaitMapper;
    private final AgentSessionNotificationMapper notificationMapper;
    private final AgentTimelineSpi timelineSpi;
    private final AgentToolCallRecordSpi toolCallRecordSpi;
    private final ApplicationEventPublisher eventPublisher;
    private final RedissonClient redissonClient;
    private final RedissonClient eventBusRedissonClient;

    public BackgroundJobServiceImpl(AgentBackgroundJobMapper jobMapper,
                                    AgentPendingWaitMapper pendingWaitMapper,
                                    AgentSessionNotificationMapper notificationMapper,
                                    AgentTimelineSpi timelineSpi,
                                    AgentToolCallRecordSpi toolCallRecordSpi,
                                    ApplicationEventPublisher eventPublisher,
                                    RedissonClient redissonClient,
                                    @Qualifier("eventBusRedissonClient") RedissonClient eventBusRedissonClient) {
        this.jobMapper = jobMapper;
        this.pendingWaitMapper = pendingWaitMapper;
        this.notificationMapper = notificationMapper;
        this.timelineSpi = timelineSpi;
        this.toolCallRecordSpi = toolCallRecordSpi;
        this.eventPublisher = eventPublisher;
        this.redissonClient = redissonClient;
        this.eventBusRedissonClient = eventBusRedissonClient;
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
        job.setStartedAt(now);
        job.setDeadlineAt(now.plusSeconds(timeoutSeconds));
        job.setOwnerInstance(instanceId);
        job.setAttempts(0);
        jobMapper.insert(job);

        String title = job.getDisplayNameCn() != null ? job.getDisplayNameCn() : job.getToolName();
        timelineSpi.recordBackgroundJob(command.getSessionId(), command.getRunId(),
                TimelineState.RUNNING.getCode(), job.getChannel(), title, null, jobId);

        publishJobEvent(job);
        log.info("Background job started: jobId={} sessionId={} runId={} tool={} channel={} timeout={}s",
                jobId, command.getSessionId(), command.getRunId(), command.getToolName(),
                job.getChannel(), timeoutSeconds);
        afterCommit(() -> {
            // Nothing else to publish on start; the event above is already queued for the UI.
        });
        return toVO(job);
    }

    @Override
    @Transactional
    public boolean settle(BackgroundJobResult result) {
        if (result == null || result.getJobId() == null || result.getJobId().isBlank()) {
            return false;
        }
        AgentBackgroundJob job = selectByJobId(result.getJobId());
        if (job == null || !BackgroundJobStatus.RUNNING.name().equals(job.getStatus())) {
            return false;
        }
        String status = normalizeStatus(result.getStatus());
        if (status == null) {
            status = BackgroundJobStatus.FAILED.name();
        }
        LocalDateTime finished = LocalDateTime.now();
        String notificationId = notifies(status) ? UUID.randomUUID().toString() : null;
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, job.getJobId())
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .set(AgentBackgroundJob::getStatus, status)
                .set(result.getResultJson() != null, AgentBackgroundJob::getResultJson, result.getResultJson())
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
        job.setResultJson(result.getResultJson());
        job.setResultSummary(result.getResultSummary());
        job.setErrorCode(result.getErrorCode());
        job.setErrorMessage(result.getErrorMessage());
        job.setFinishedAt(finished);
        job.setNotificationId(notificationId);
        markJobWaitConditionsReady(job);
        syncToolCallArtifact(job, result);
        timelineSpi.updateBackgroundJob(job.getSessionId(), job.getJobId(),
                timelineState(status), status, job.getDisplayNameCn() != null ? job.getDisplayNameCn() : job.getToolName());
        publishJobEvent(job);

        if (notificationId != null) {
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
        // Publish for every terminal status: wait(jobId) runs are woken by this event even when no
        // model notification exists (cancel/interrupted).
        BackgroundJobSettledMessage message = new BackgroundJobSettledMessage(
                job.getJobId(), job.getSessionId(), notificationId, status);
        afterCommit(() -> publishSettledMessage(message));
        log.info("Background job settled: jobId={} status={} notificationId={}",
                job.getJobId(), status, notificationId);
        return true;
    }

    /**
     * Atomically turns job-wait conditions bound to a suspension READY in the same transaction as the
     * job's terminal write. Legacy (un-suspension) rows stay PENDING and are woken by the listener.
     */
    private void markJobWaitConditionsReady(AgentBackgroundJob job) {
        if (job == null || job.getJobId() == null) {
            return;
        }
        String result = job.getResultJson();
        if (result == null || result.isBlank()) {
            result = job.getResultSummary();
        }
        if (result == null || result.isBlank()) {
            result = job.getErrorMessage();
        }
        LocalDateTime now = LocalDateTime.now();
        pendingWaitMapper.update(null, new LambdaUpdateWrapper<AgentPendingWait>()
                .eq(AgentPendingWait::getKind, WaitConstants.KIND_JOB)
                .eq(AgentPendingWait::getReason, job.getJobId())
                .isNotNull(AgentPendingWait::getSuspensionId)
                .eq(AgentPendingWait::getStatus, WaitConstants.WAITING_STATUS)
                .set(AgentPendingWait::getStatus, WaitConstants.READY_STATUS)
                .set(AgentPendingWait::getOutcome, WaitConstants.OUTCOME_SETTLED)
                .set(AgentPendingWait::getResultJson, result)
                .set(AgentPendingWait::getReadyAt, now)
                .set(AgentPendingWait::getUpdatedAt, now));
    }

    /**
     * Async tool calls persist the "running" receipt as their artifact. Replace it with the settled
     * result so a resumed run rebuilds history with the real output (and screenshot replay can see
     * {@code data.screenshot}) instead of a jobId receipt the model can only poll.
     */
    private void syncToolCallArtifact(AgentBackgroundJob job, BackgroundJobResult result) {
        String artifact = firstNonBlank(result.getResultJson(), result.getResultSummary(),
                result.getErrorMessage());
        if (artifact == null || job.getRunId() == null || job.getCallId() == null
                || job.getCallId().isBlank()) {
            return;
        }
        try {
            AgentToolCallRecordVO record = toolCallRecordSpi.getByRunAndCallId(job.getRunId(), job.getCallId());
            if (record == null) {
                return;
            }
            toolCallRecordSpi.updateStatus(record.getId(), record.getStatus(), artifact, null);
            // HistoryLoader prefers the compressed copy; keep both on the same settled payload.
            toolCallRecordSpi.updateCompressedArtifact(record.getId(), artifact);
        } catch (Exception e) {
            log.warn("Background job artifact sync failed: jobId={} runId={} callId={} error={}",
                    job.getJobId(), job.getRunId(), job.getCallId(), e.getMessage());
        }
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }

    @Override
    @Transactional
    public BackgroundJobVO cancel(String jobId, String operator) {
        AgentBackgroundJob job = selectByJobId(jobId);
        if (job == null) {
            return null;
        }
        if (BackgroundJobStatus.isTerminalCode(job.getStatus())) {
            return toVO(job);
        }
        LocalDateTime now = LocalDateTime.now();
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, jobId)
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .set(AgentBackgroundJob::getStatus, BackgroundJobStatus.CANCELLED.name())
                .set(AgentBackgroundJob::getFinishedAt, now)
                .set(AgentBackgroundJob::getCancelRequestedAt, now)
                .set(AgentBackgroundJob::getResultSummary, BackgroundJobConstants.CANCELLED_MESSAGE)
                .set(AgentBackgroundJob::getErrorCode, BackgroundJobConstants.CANCELLED_CODE)
                .set(AgentBackgroundJob::getErrorMessage, BackgroundJobConstants.CANCELLED_MESSAGE)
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
        markJobWaitConditionsReady(job);
        timelineSpi.updateBackgroundJob(job.getSessionId(), job.getJobId(),
                TimelineState.CANCELLED.getCode(), BackgroundJobStatus.CANCELLED.name(),
                job.getDisplayNameCn() != null ? job.getDisplayNameCn() : job.getToolName());
        publishJobEvent(job);
        // Manual stop does not start a new run for an idle session, but a run suspended in wait(jobId)
        // for this job must wake with the cancelled result instead of waiting for its timeout.
        BackgroundJobSettledMessage cancelMessage = new BackgroundJobSettledMessage(
                job.getJobId(), job.getSessionId(), null, BackgroundJobStatus.CANCELLED.name());
        afterCommit(() -> publishSettledMessage(cancelMessage));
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
                settle(BackgroundJobResult.builder()
                        .jobId(job.getJobId())
                        .status(BackgroundJobStatus.TIMED_OUT.name())
                        .errorCode(BackgroundJobConstants.TIMEOUT_CODE)
                        .errorMessage(BackgroundJobConstants.TIMEOUT_MESSAGE)
                        .resultSummary(BackgroundJobConstants.TIMEOUT_MESSAGE)
                        .build());
            }
        }
    }

    @Override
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
            } else if (settle(BackgroundJobResult.builder()
                    .jobId(job.getJobId())
                    .status(BackgroundJobStatus.TIMED_OUT.name())
                    .errorCode(BackgroundJobConstants.TIMEOUT_CODE)
                    .errorMessage(BackgroundJobConstants.TIMEOUT_MESSAGE)
                    .resultSummary(BackgroundJobConstants.TIMEOUT_MESSAGE)
                    .build())) {
                changed++;
            }
        }
        return changed;
    }

    private boolean markInterrupted(AgentBackgroundJob job, LocalDateTime now) {
        int updated = jobMapper.update(null, new LambdaUpdateWrapper<AgentBackgroundJob>()
                .eq(AgentBackgroundJob::getJobId, job.getJobId())
                .eq(AgentBackgroundJob::getStatus, BackgroundJobStatus.RUNNING.name())
                .set(AgentBackgroundJob::getStatus, BackgroundJobStatus.INTERRUPTED.name())
                .set(AgentBackgroundJob::getFinishedAt, now)
                .set(AgentBackgroundJob::getErrorCode, BackgroundJobConstants.INTERRUPTED_CODE)
                .set(AgentBackgroundJob::getErrorMessage, BackgroundJobConstants.INTERRUPTED_MESSAGE)
                .set(AgentBackgroundJob::getResultSummary, BackgroundJobConstants.INTERRUPTED_MESSAGE));
        if (updated == 0) {
            return false;
        }
        job.setStatus(BackgroundJobStatus.INTERRUPTED.name());
        job.setFinishedAt(now);
        job.setErrorCode(BackgroundJobConstants.INTERRUPTED_CODE);
        job.setErrorMessage(BackgroundJobConstants.INTERRUPTED_MESSAGE);
        markJobWaitConditionsReady(job);
        timelineSpi.updateBackgroundJob(job.getSessionId(), job.getJobId(),
                TimelineState.FAILED.getCode(), BackgroundJobStatus.INTERRUPTED.name(),
                job.getDisplayNameCn() != null ? job.getDisplayNameCn() : job.getToolName());
        publishJobEvent(job);
        BackgroundJobSettledMessage interruptedMessage = new BackgroundJobSettledMessage(
                job.getJobId(), job.getSessionId(), null, BackgroundJobStatus.INTERRUPTED.name());
        afterCommit(() -> publishSettledMessage(interruptedMessage));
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
        vo.setFinishedAt(job.getFinishedAt() != null ? job.getFinishedAt().toString() : null);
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
