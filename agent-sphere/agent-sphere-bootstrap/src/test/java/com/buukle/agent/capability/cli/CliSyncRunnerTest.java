package com.buukle.agent.capability.cli;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.domain.CapabilityCliHub;
import com.buukle.agent.capability.cli.dtvo.constants.CliConstants;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncOutcome;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncRunStatusEnum;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncTriggerEnum;
import com.buukle.agent.capability.cli.dtvo.vo.CliSyncRunVO;
import com.buukle.agent.capability.cli.service.CapabilityCliService;
import com.buukle.agent.capability.cli.service.impl.CliSyncRunner;
import com.buukle.agent.common.config.SystemConfigSpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.Executor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** CLI auto-update runner: scan condition, outcome accounting, lock/switch/error handling. */
@ExtendWith(MockitoExtension.class)
class CliSyncRunnerTest {

    private static final int BATCH_SIZE = 2;

    @Mock
    private CapabilityCliService cliService;
    @Mock
    private SystemConfigSpi systemConfigSpi;
    @Mock
    private RedissonClient redissonClient;
    @Mock
    private RLock lock;
    @Mock
    private Executor syncExecutor;

    private CliSyncRunner runner;

    @BeforeEach
    void setUp() {
        com.baomidou.mybatisplus.core.MybatisConfiguration cfg =
                new com.baomidou.mybatisplus.core.MybatisConfiguration();
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(cfg, ""), CapabilityCli.class);
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(cfg, ""), CapabilityCliHub.class);
        runner = new CliSyncRunner(cliService, systemConfigSpi, redissonClient, syncExecutor);
        ReflectionTestUtils.setField(runner, "batchSize", BATCH_SIZE);
        lenient().when(redissonClient.getLock(anyString())).thenReturn(lock);
        lenient().when(lock.tryLock()).thenReturn(true);
        lenient().when(systemConfigSpi.get(eq(CliConstants.CONFIG_CLI_AUTO_UPDATE_ENABLED), anyString()))
                .thenReturn("true");
        lenient().when(systemConfigSpi.get(eq(CliConstants.CONFIG_CLI_SYNC_LOG_RETENTION_DAYS), any()))
                .thenReturn("30");
    }

    private CapabilityCli copy(Long id, Long hubId) {
        CapabilityCli cli = new CapabilityCli();
        cli.setId(id);
        cli.setHubCliId(hubId);
        cli.setOriginVersion(1);
        cli.setVersion(1);
        cli.setAutoUpdate(true);
        cli.setCreatedAt(LocalDateTime.now().minusDays(400));
        return cli;
    }

    private Page<CapabilityCli> pageOf(List<CapabilityCli> rows) {
        Page<CapabilityCli> page = new Page<>(1, BATCH_SIZE);
        page.setRecords(rows);
        page.setTotal(rows.size());
        return page;
    }

    @Test
    void sweepQueryHasNoTimeWindowAndTargetsHubCopies() {
        given(cliService.page(any(), any())).willReturn(new Page<>());

        CliSyncRunVO run = runner.runSync(CliSyncTriggerEnum.TRIGGER_SCHEDULED);

        ArgumentCaptor<LambdaQueryWrapper<CapabilityCli>> captor =
                ArgumentCaptor.forClass(LambdaQueryWrapper.class);
        verify(cliService).page(any(), captor.capture());
        String sql = captor.getValue().getTargetSql();
        assertTrue(sql.toLowerCase().contains("auto_update = ?"), sql);
        assertTrue(sql.toUpperCase().contains("HUB_CLI_ID IS NOT NULL"), sql);
        assertFalse(sql.toLowerCase().contains("created_at"), sql);
        assertTrue(((java.util.Map<?, ?>) captor.getValue().getParamNameValuePairs()).values()
                .stream().noneMatch(v -> v instanceof LocalDateTime));
        assertEquals(CliSyncRunStatusEnum.STATUS_SUCCESS, run.getStatus());
        assertEquals(0, run.getScannedCount());
    }

    @Test
    void sweepPagesAndCountsOutcomes() {
        given(cliService.page(any(), any()))
                .willReturn(pageOf(List.of(copy(1L, 10L), copy(2L, 10L))))
                .willReturn(pageOf(List.of(copy(3L, 11L))));
        given(cliService.syncWithOutcome(any()))
                .willReturn(CliSyncOutcome.UPDATED)
                .willReturn(CliSyncOutcome.VERSION_NOT_AHEAD)
                .willReturn(CliSyncOutcome.SOURCE_GONE);

        CliSyncRunVO run = runner.runSync(CliSyncTriggerEnum.TRIGGER_SCHEDULED);

        verify(cliService, org.mockito.Mockito.times(2)).page(any(), any());
        verify(cliService, org.mockito.Mockito.times(3)).syncWithOutcome(any());
        assertEquals(CliSyncRunStatusEnum.STATUS_SUCCESS, run.getStatus());
        assertEquals(3, run.getScannedCount());
        assertEquals(1, run.getUpdated());
        assertEquals(2, run.getSkipped());
        assertEquals(2, run.getDetail().size());
        assertTrue(run.getDetail().stream().anyMatch(d -> "SOURCE_GONE".equals(d.getReason())));
    }

    @Test
    void sweepIsolatesPerCopyFailure() {
        given(cliService.page(any(), any()))
                .willReturn(pageOf(List.of(copy(1L, 10L), copy(2L, 10L))))
                .willReturn(new Page<>());
        given(cliService.syncWithOutcome(any()))
                .willThrow(new RuntimeException("boom"))
                .willReturn(CliSyncOutcome.UPDATED);

        CliSyncRunVO run = runner.runSync(CliSyncTriggerEnum.TRIGGER_MANUAL);

        assertEquals(2, run.getScannedCount());
        assertEquals(1, run.getUpdated());
        assertEquals(1, run.getSkipped());
        assertTrue(run.getDetail().stream().anyMatch(d -> d.getReason().contains("ERROR: boom")));
    }

    @Test
    void submitSyncReturnsRunningRecordImmediately() {
        CliSyncRunVO run = runner.submitSync(CliSyncTriggerEnum.TRIGGER_MANUAL);

        assertEquals(CliSyncRunStatusEnum.STATUS_RUNNING, run.getStatus());
        assertEquals(CliSyncTriggerEnum.TRIGGER_MANUAL, run.getTriggerType());
        verify(syncExecutor).execute(any(Runnable.class));
        verify(cliService, never()).page(any(), any());
    }

    @Test
    void lockBusyRecordsSkipped() {
        given(lock.tryLock()).willReturn(false);

        CliSyncRunVO run = runner.runSync(CliSyncTriggerEnum.TRIGGER_SCHEDULED);

        assertEquals(CliSyncRunStatusEnum.STATUS_SKIPPED, run.getStatus());
        assertTrue(run.getSkipReason().contains("already running"));
        verify(cliService, never()).page(any(), any());
    }

    @Test
    void disabledSwitchRecordsSkipped() {
        given(systemConfigSpi.get(eq(CliConstants.CONFIG_CLI_AUTO_UPDATE_ENABLED), anyString()))
                .willReturn("false");

        CliSyncRunVO run = runner.runSync(CliSyncTriggerEnum.TRIGGER_SCHEDULED);

        assertEquals(CliSyncRunStatusEnum.STATUS_SKIPPED, run.getStatus());
        assertTrue(run.getSkipReason().contains(CliConstants.CONFIG_CLI_AUTO_UPDATE_ENABLED));
        verify(cliService, never()).page(any(), any());
    }

    @Test
    void failureMarksFailedAndRethrows() {
        given(cliService.page(any(), any())).willThrow(new RuntimeException("db down"));

        assertThrows(RuntimeException.class, () -> runner.runSync(CliSyncTriggerEnum.TRIGGER_SCHEDULED));

        CliSyncRunVO run = runner.getRun(1L);
        assertEquals(CliSyncRunStatusEnum.STATUS_FAILED, run.getStatus());
        assertEquals("db down", run.getErrorMessage());
        verify(lock).unlock();
    }

    @Test
    void listRunsFiltersAndPagesRecords() {
        given(cliService.page(any(), any())).willReturn(new Page<>());
        runner.runSync(CliSyncTriggerEnum.TRIGGER_MANUAL);
        runner.runSync(CliSyncTriggerEnum.TRIGGER_SCHEDULED);

        var page = runner.listRuns(CliSyncTriggerEnum.TRIGGER_MANUAL, null, 1, 10);

        assertEquals(1, page.getTotal());
        assertEquals(1, page.getRecords().size());
        assertEquals(CliSyncTriggerEnum.TRIGGER_MANUAL, page.getRecords().get(0).getTriggerType());
        assertNotNull(runner.getRun(page.getRecords().get(0).getId()));
    }
}
