package com.buukle.agent.capability.cli.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.dtvo.constants.CliConstants;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncOutcome;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncRunStatusEnum;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncTriggerEnum;
import com.buukle.agent.capability.cli.dtvo.vo.CliSyncRunVO;
import com.buukle.agent.capability.cli.service.CapabilityCliService;
import com.buukle.agent.common.config.SystemConfigSpi;
import com.buukle.agent.common.support.AbstractRecordedTask;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicLong;

/**
 * CLI Hub automatic update runner.
 *
 * <p>Scans every local copy with {@code auto_update = true AND hub_cli_id IS NOT NULL}, syncs
 * it from the current hub snapshot and records one execution result per round. V232 does not
 * define a dedicated CLI sync-run table, so execution records are kept in a bounded in-memory
 * ring for polling and diagnostics.
 */
@Slf4j
@Component
public class CliSyncRunner extends AbstractRecordedTask<CliSyncRunVO, String> {

    private static final String LOCK_KEY = "scheduler:cli-auto-update";
    private static final String TASK_NAME = "CLI auto-update sync";
    private static final String SKIP_DISABLED_REASON =
            "Auto-sync master switch cli.auto-update-enabled is false; skipped this time";

    private final CapabilityCliService capabilityCliService;
    private final SystemConfigSpi systemConfigSpi;
    private final Executor syncExecutor;
    private final AtomicLong idSequence = new AtomicLong();
    private final Map<Long, CliSyncRunVO> runs = new ConcurrentHashMap<>();

    @Value("${buukle.agent.cli.auto-update-batch-size:100}")
    private int batchSize = CliConstants.DEFAULT_SYNC_BATCH_SIZE;

    public CliSyncRunner(CapabilityCliService capabilityCliService,
                         SystemConfigSpi systemConfigSpi,
                         RedissonClient redissonClient,
                         @Qualifier("runtimeAsyncExecutor") Executor syncExecutor) {
        super(redissonClient);
        this.capabilityCliService = capabilityCliService;
        this.systemConfigSpi = systemConfigSpi;
        this.syncExecutor = syncExecutor;
    }

    // ==================== entry points ====================

    @Scheduled(fixedDelayString = "${buukle.agent.cli.auto-update-interval:PT5M}")
    public void scheduledSync() {
        submitSync(CliSyncTriggerEnum.TRIGGER_SCHEDULED);
    }

    /** Submits one round asynchronously and returns the initial RUNNING record immediately. */
    public CliSyncRunVO submitSync(String trigger) {
        String operator = currentOperator();
        Long recordId = insertRunning(trigger, operator);
        syncExecutor.execute(() -> runWithLock(trigger, recordId, operator, System.currentTimeMillis()));
        return getRun(recordId);
    }

    /** Runs one round synchronously and returns the final record (used by tests). */
    public CliSyncRunVO runSync(String trigger) {
        String operator = currentOperator();
        Long recordId = insertRunning(trigger, operator);
        runWithLock(trigger, recordId, operator, System.currentTimeMillis());
        return getRun(recordId);
    }

    public CliSyncRunVO getRun(Long id) {
        CliSyncRunVO row = id == null ? null : runs.get(id);
        return row == null ? null : copyRun(row);
    }

    public IPage<CliSyncRunVO> listRuns(String triggerType, String status, long page, long size) {
        long current = Math.max(1L, page);
        long pageSize = Math.max(1L, size);
        List<CliSyncRunVO> matched = runs.values().stream()
                .filter(run -> triggerType == null || triggerType.isBlank()
                        || triggerType.equals(run.getTriggerType()))
                .filter(run -> status == null || status.isBlank() || status.equals(run.getStatus()))
                .sorted(Comparator
                        .comparing(CliSyncRunVO::getStartedAt,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(CliSyncRunVO::getId,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::copyRun)
                .toList();
        long total = matched.size();
        int from = (int) Math.min(total, (current - 1) * pageSize);
        int to = (int) Math.min(total, from + pageSize);
        List<CliSyncRunVO> records = from >= to
                ? List.of()
                : new ArrayList<>(matched.subList(from, to));
        Page<CliSyncRunVO> result = new Page<>(current, pageSize, total);
        result.setRecords(records);
        return result;
    }

    // ==================== AbstractRecordedTask skeleton ====================

    @Override
    protected String lockKey() {
        return LOCK_KEY;
    }

    @Override
    protected String taskName() {
        return TASK_NAME;
    }

    @Override
    protected Long insertRunning(String trigger, String operator) {
        long id = idSequence.incrementAndGet();
        CliSyncRunVO run = new CliSyncRunVO();
        run.setId(id);
        run.setTriggerType(trigger);
        run.setStatus(CliSyncRunStatusEnum.STATUS_RUNNING);
        run.setScannedCount(0);
        run.setHandled(0);
        run.setUpdated(0);
        run.setSkipped(0);
        run.setStartedAt(LocalDateTime.now());
        run.setCreatedBy(operator);
        run.setStale(false);
        runs.put(id, run);
        pruneRecords(id);
        return id;
    }

    @Override
    protected CliSyncRunVO doRun(String trigger, Long recordId, String operator, long startedAtMillis) {
        if (!isEnabled()) {
            markSkipped(recordId, SKIP_DISABLED_REASON, System.currentTimeMillis() - startedAtMillis, operator);
            return getRun(recordId);
        }
        return sweep(recordId, operator, startedAtMillis);
    }

    @Override
    protected void markSkipped(Long recordId, String reason, long elapsedMillis, String operator) {
        CliSyncRunVO run = runs.get(recordId);
        if (run == null) {
            return;
        }
        synchronized (run) {
            run.setStatus(CliSyncRunStatusEnum.STATUS_SKIPPED);
            run.setSkipReason(reason);
            run.setElapsedMs(elapsedMillis);
            run.setFinishedAt(LocalDateTime.now());
            run.setStale(false);
        }
    }

    @Override
    protected void markFailed(Long recordId, Exception e, long elapsedMillis, String operator) {
        CliSyncRunVO run = runs.get(recordId);
        if (run == null) {
            return;
        }
        synchronized (run) {
            run.setStatus(CliSyncRunStatusEnum.STATUS_FAILED);
            run.setErrorMessage(abbreviate(e == null ? null : e.getMessage()));
            run.setElapsedMs(elapsedMillis);
            run.setFinishedAt(LocalDateTime.now());
            run.setStale(false);
        }
    }

    // ==================== sweep ====================

    private CliSyncRunVO sweep(Long recordId, String operator, long startedAtMillis) {
        int sizeLimit = Math.max(batchSize, 1);
        int scanned = 0;
        int updated = 0;
        int skipped = 0;
        int failed = 0;
        List<CliSyncRunVO.SkippedCopy> detail = new ArrayList<>();

        long pageNo = 1;
        while (true) {
            Page<CapabilityCli> page = capabilityCliService.page(
                    new Page<>(pageNo, sizeLimit),
                    new LambdaQueryWrapper<CapabilityCli>()
                            .eq(CapabilityCli::getAutoUpdate, true)
                            .isNotNull(CapabilityCli::getHubCliId)
                            .orderByAsc(CapabilityCli::getId));
            List<CapabilityCli> copies = page == null ? null : page.getRecords();
            if (copies == null || copies.isEmpty()) {
                break;
            }
            scanned += copies.size();
            for (CapabilityCli copy : copies) {
                try {
                    CliSyncOutcome outcome = capabilityCliService.syncWithOutcome(copy);
                    if (outcome == CliSyncOutcome.UPDATED) {
                        updated++;
                    } else {
                        skipped++;
                        if (detail.size() < CliConstants.MAX_SKIP_DETAIL_ITEMS) {
                            detail.add(toSkippedCopy(copy, outcome.name()));
                        }
                    }
                } catch (Exception e) {
                    skipped++;
                    failed++;
                    if (detail.size() < CliConstants.MAX_SKIP_DETAIL_ITEMS) {
                        detail.add(toSkippedCopy(copy, "ERROR: " + e.getMessage()));
                    }
                    log.warn("{} failed: copyId={}, hubCliId={}", TASK_NAME, copy.getId(),
                            copy.getHubCliId(), e);
                }
            }
            if (copies.size() < sizeLimit) {
                break;
            }
            pageNo++;
        }

        long elapsed = System.currentTimeMillis() - startedAtMillis;
        CliSyncRunVO run = runs.get(recordId);
        if (run != null) {
            synchronized (run) {
                run.setStatus(CliSyncRunStatusEnum.STATUS_SUCCESS);
                run.setScannedCount(scanned);
                run.setHandled(scanned);
                run.setUpdated(updated);
                run.setSkipped(skipped);
                run.setBatchSize(sizeLimit);
                run.setDetail(detail);
                run.setElapsedMs(elapsed);
                run.setFinishedAt(LocalDateTime.now());
                run.setStale(false);
            }
        }
        if (failed > 0) {
            log.warn("{} finished with failures: scanned={}, updated={}, skipped={}, failed={}, elapsed={}ms",
                    TASK_NAME, scanned, updated, skipped, failed, elapsed);
        } else {
            log.debug("{} done: scanned={}, updated={}, skipped={}, elapsed={}ms",
                    TASK_NAME, scanned, updated, skipped, elapsed);
        }
        return getRun(recordId);
    }

    private CliSyncRunVO.SkippedCopy toSkippedCopy(CapabilityCli copy, String reason) {
        CliSyncRunVO.SkippedCopy item = new CliSyncRunVO.SkippedCopy();
        item.setCopyId(copy.getId());
        item.setHubCliId(copy.getHubCliId());
        item.setReason(reason);
        item.setOriginVersion(copy.getOriginVersion());
        return item;
    }

    // ==================== configuration ====================

    private boolean isEnabled() {
        String raw = systemConfigSpi == null ? null
                : systemConfigSpi.get(CliConstants.CONFIG_CLI_AUTO_UPDATE_ENABLED, CliConstants.CONFIG_TRUE);
        if (raw == null || raw.isBlank()) {
            return true;
        }
        String value = raw.trim();
        if ("true".equalsIgnoreCase(value) || "1".equals(value)) {
            return true;
        }
        if ("false".equalsIgnoreCase(value) || "0".equals(value)) {
            return false;
        }
        return true;
    }

    private int resolveLogRetentionDays() {
        String raw = systemConfigSpi == null ? null
                : systemConfigSpi.get(CliConstants.CONFIG_CLI_SYNC_LOG_RETENTION_DAYS, null);
        if (raw == null || raw.isBlank()) {
            return CliConstants.DEFAULT_SYNC_LOG_RETENTION_DAYS;
        }
        try {
            int value = Integer.parseInt(raw.trim());
            if (value > 0) {
                return value;
            }
        } catch (NumberFormatException ignored) {
            // Fall back to the default retention.
        }
        return CliConstants.DEFAULT_SYNC_LOG_RETENTION_DAYS;
    }

    private void pruneRecords(Long keepId) {
        if (runs.size() <= CliConstants.MAX_SYNC_RUN_RECORDS) {
            return;
        }
        LocalDateTime cutoff = LocalDateTime.now().minusDays(resolveLogRetentionDays());
        runs.entrySet().removeIf(entry -> {
            if (entry.getKey().equals(keepId)) {
                return false;
            }
            CliSyncRunVO run = entry.getValue();
            return run.getStartedAt() == null || run.getStartedAt().isBefore(cutoff);
        });
        while (runs.size() > CliConstants.MAX_SYNC_RUN_RECORDS) {
            Long oldest = runs.entrySet().stream()
                    .filter(entry -> !entry.getKey().equals(keepId))
                    .min(Comparator.comparing(entry -> entry.getValue().getId(),
                            Comparator.nullsFirst(Comparator.naturalOrder())))
                    .map(Map.Entry::getKey)
                    .orElse(null);
            if (oldest == null) {
                break;
            }
            runs.remove(oldest);
        }
    }

    private CliSyncRunVO copyRun(CliSyncRunVO source) {
        CliSyncRunVO copy = new CliSyncRunVO();
        synchronized (source) {
            copy.setId(source.getId());
            copy.setTriggerType(source.getTriggerType());
            copy.setStatus(source.getStatus());
            copy.setScannedCount(source.getScannedCount());
            copy.setHandled(source.getHandled());
            copy.setUpdated(source.getUpdated());
            copy.setSkipped(source.getSkipped());
            copy.setBatchSize(source.getBatchSize());
            copy.setSkipReason(source.getSkipReason());
            copy.setErrorMessage(source.getErrorMessage());
            copy.setElapsedMs(source.getElapsedMs());
            copy.setStartedAt(source.getStartedAt());
            copy.setFinishedAt(source.getFinishedAt());
            copy.setStale(source.getStale());
            copy.setCreatedBy(source.getCreatedBy());
            if (source.getDetail() != null) {
                List<CliSyncRunVO.SkippedCopy> detail = new ArrayList<>(source.getDetail().size());
                for (CliSyncRunVO.SkippedCopy item : source.getDetail()) {
                    CliSyncRunVO.SkippedCopy itemCopy = new CliSyncRunVO.SkippedCopy();
                    itemCopy.setCopyId(item.getCopyId());
                    itemCopy.setHubCliId(item.getHubCliId());
                    itemCopy.setReason(item.getReason());
                    itemCopy.setOriginVersion(item.getOriginVersion());
                    itemCopy.setHubVersion(item.getHubVersion());
                    detail.add(itemCopy);
                }
                copy.setDetail(detail);
            }
        }
        return copy;
    }
}
