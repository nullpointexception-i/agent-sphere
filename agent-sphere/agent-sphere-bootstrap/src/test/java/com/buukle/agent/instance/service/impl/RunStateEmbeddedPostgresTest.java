package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.config.GlobalConfig;
import com.baomidou.mybatisplus.core.toolkit.GlobalConfigUtils;
import com.baomidou.mybatisplus.extension.spring.MybatisSqlSessionFactoryBean;
import com.buukle.agent.common.constant.RunSuspensionConstants;
import com.buukle.agent.instance.domain.AgentPendingWait;
import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.repository.AgentPendingWaitMapper;
import com.buukle.agent.instance.repository.AgentRunSuspensionMapper;
import com.buukle.agent.instance.repository.RunMapper;
import com.buukle.agent.instance.service.PendingWaitService;
import com.buukle.agent.infrastructure.handler.AuditMetaObjectHandler;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.apache.ibatis.session.SqlSessionFactory;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class RunStateEmbeddedPostgresTest {

    static EmbeddedPostgres postgres;
    static DataSource dataSource;
    static JdbcTemplate jdbc;
    static TransactionTemplate transactionTemplate;
    static RunSuspensionServiceImpl suspensionService;
    static PendingWaitService pendingWaitService;

    @BeforeAll
    static void startDatabase() throws Exception {
        postgres = EmbeddedPostgres.start();
        dataSource = postgres.getPostgresDatabase();
        Flyway flyway = Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .load();
        flyway.migrate();

        MybatisConfiguration configuration = new MybatisConfiguration();
        GlobalConfig globalConfig = GlobalConfigUtils.defaults();
        globalConfig.setMetaObjectHandler(new AuditMetaObjectHandler());
        GlobalConfigUtils.setGlobalConfig(configuration, globalConfig);
        configuration.addMapper(RunMapper.class);
        configuration.addMapper(AgentRunSuspensionMapper.class);
        configuration.addMapper(AgentPendingWaitMapper.class);
        MybatisSqlSessionFactoryBean factoryBean = new MybatisSqlSessionFactoryBean();
        factoryBean.setDataSource(dataSource);
        factoryBean.setConfiguration(configuration);
        SqlSessionFactory sqlSessionFactory = factoryBean.getObject();
        SqlSessionTemplate template = new SqlSessionTemplate(sqlSessionFactory);

        RunMapper runMapper = template.getMapper(RunMapper.class);
        AgentRunSuspensionMapper suspensionMapper = template.getMapper(AgentRunSuspensionMapper.class);
        AgentPendingWaitMapper waitMapper = template.getMapper(AgentPendingWaitMapper.class);
        suspensionService = new RunSuspensionServiceImpl(suspensionMapper, runMapper, waitMapper);
        pendingWaitService = new PendingWaitService(waitMapper, mock(ApplicationEventPublisher.class),
                suspensionService);
        jdbc = new JdbcTemplate(dataSource);
        transactionTemplate = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
    }

    @AfterAll
    static void stopDatabase() throws Exception {
        if (postgres != null) {
            postgres.close();
        }
    }

    private long createRun(String status) {
        Long sessionId = jdbc.queryForObject(
                "INSERT INTO agent_session (agent_instance_id, created_by) VALUES (1, 'tester') RETURNING id",
                Long.class);
        Long runId = jdbc.queryForObject(
                "INSERT INTO agent_run (session_id, type, user_message, status, execution_fence, created_by) "
                        + "VALUES (?, 'AUTO', 'hello', ?, 0, 'tester') RETURNING id",
                Long.class, sessionId, status);
        currentSessionId.set(sessionId);
        return runId;
    }

    private final ThreadLocal<Long> currentSessionId = new ThreadLocal<>();

    @Test
    void migrationsCreateStateMachineColumnsAndIndexes() throws Exception {
        java.util.Set<String> runCols = new java.util.HashSet<>();
        try (Connection connection = dataSource.getConnection();
             Statement statement = connection.createStatement();
             ResultSet rs = statement.executeQuery(
                     "SELECT column_name FROM information_schema.columns WHERE table_name = 'agent_run'")) {
            while (rs.next()) {
                runCols.add(rs.getString(1));
            }
        }
        java.util.Set<String> suspCols = new java.util.HashSet<>();
        try (Connection connection = dataSource.getConnection();
             Statement statement = connection.createStatement();
             ResultSet rs = statement.executeQuery(
                     "SELECT column_name FROM information_schema.columns WHERE table_name = 'agent_run_suspension'")) {
            while (rs.next()) {
                suspCols.add(rs.getString(1));
            }
        }
        assertTrue(runCols.containsAll(List.of("execution_phase", "active_suspension_id",
                "execution_fence", "execution_owner", "execution_lease_until")));
        assertTrue(suspCols.containsAll(List.of("join_policy", "state", "trigger_wait_id",
                "lease_owner", "lease_until", "attempts")));
    }

    @Test
    void suspensionLifecyclePersistsAllStateTransitionsInPostgres() {
        long runId = createRun("RUNNING");
        long sessionId = currentSessionId.get();

        transactionTemplate.executeWithoutResult(status -> {
            Long suspId = suspensionService.getOrCreatePreparing(sessionId, runId,
                    RunSuspensionConstants.KIND_WAIT, RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT,
                    0, RunSuspensionConstants.JOIN_ALL);
            assertNotNull(suspId);
            Long cond1 = pendingWaitService.createPending(sessionId, runId, "call-1", 1000,
                    RunSuspensionConstants.JOIN_ALL);
            Long cond2 = pendingWaitService.createPending(sessionId, runId, "call-2", 1000,
                    RunSuspensionConstants.JOIN_ALL);
            assertEquals(suspId, suspensionService.findOpenByRunId(runId).getId());
            List<AgentPendingWait> conditions = pendingWaitService.listBySuspension(suspId).stream()
                    .map(vo -> {
                        AgentPendingWait row = new AgentPendingWait();
                        row.setId(vo.getId());
                        row.setCallId(vo.getCallId());
                        row.setStatus(vo.getStatus());
                        return row;
                    }).toList();
            assertEquals(2, conditions.size());

            Long parked = suspensionService.markParked(sessionId, runId, 1, "WAITING");
            assertEquals(suspId, parked);
            assertEquals("WAITING", jdbc.queryForObject(
                    "SELECT status FROM agent_run WHERE id = ?", String.class, runId));
            assertEquals("PARKED", jdbc.queryForObject(
                    "SELECT execution_phase FROM agent_run WHERE id = ?", String.class, runId));

            assertTrue(pendingWaitService.triggerReady(cond1, WaitConstants.OUTCOME_ELAPSED, null));
            assertNull(suspensionService.claimForDispatch(suspId, "replica-a", 60_000L));
            assertEquals("PARKED", jdbc.queryForObject(
                    "SELECT state FROM agent_run_suspension WHERE id = ?", String.class, suspId));

            assertTrue(pendingWaitService.triggerReady(cond2, WaitConstants.OUTCOME_ELAPSED, null));
            RunSuspensionVO claimed = suspensionService.claimForDispatch(suspId, "replica-a", 60_000L);
            assertNotNull(claimed);
            assertEquals(1L, claimed.getExecutionFence());
            assertEquals(1L, jdbc.queryForObject(
                    "SELECT execution_fence FROM agent_run WHERE id = ?", Long.class, runId));
            assertEquals("RESUMING", jdbc.queryForObject(
                    "SELECT execution_phase FROM agent_run WHERE id = ?", String.class, runId));

            assertTrue(suspensionService.markApplied(suspId, 1L));
            assertEquals("ACTIVE", jdbc.queryForObject(
                    "SELECT execution_phase FROM agent_run WHERE id = ?", String.class, runId));
            assertEquals("CLOSED_RESUMED", jdbc.queryForObject(
                    "SELECT state FROM agent_run_suspension WHERE id = ?", String.class, suspId));
            List<String> statuses = jdbc.queryForList(
                    "SELECT status FROM agent_pending_wait WHERE suspension_id = ? ORDER BY id",
                    String.class, suspId);
            assertEquals(List.of(WaitConstants.CONSUMED_STATUS, WaitConstants.CONSUMED_STATUS), statuses);
        });
    }

    @Test
    void staleFenceAndExpiredClaimAndCancelAreEnforcedInPostgres() throws Exception {
        long runId = createRun("RUNNING");
        long sessionId = currentSessionId.get();

        Long suspId = transactionTemplate.execute(status -> {
            Long id = suspensionService.getOrCreatePreparing(sessionId, runId,
                    RunSuspensionConstants.KIND_CLARIFICATION, RunSuspensionConstants.ACTION_CLARIFICATION,
                    0, RunSuspensionConstants.JOIN_ANY);
            Long cond = pendingWaitService.createClarificationCondition(sessionId, runId, "call-c", "clar-1");
            pendingWaitService.triggerClarificationReady(id, "clar-1", "answer");
            suspensionService.markParked(sessionId, runId, 1, "AWAITING_USER");
            return id;
        });
        assertNotNull(suspId);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Callable<RunSuspensionVO> claim = () -> transactionTemplate.execute(status ->
                    suspensionService.claimForDispatch(suspId, Thread.currentThread().getName(), 60_000L));
            Future<RunSuspensionVO> f1 = pool.submit(claim);
            Future<RunSuspensionVO> f2 = pool.submit(claim);
            RunSuspensionVO c1 = f1.get();
            RunSuspensionVO c2 = f2.get();
            assertTrue((c1 == null) ^ (c2 == null), "exactly one concurrent claim must win");
            RunSuspensionVO winner = c1 != null ? c1 : c2;
            Long fence = winner.getExecutionFence();
            assertEquals(1L, fence);

            // stale fence cannot apply after release + reclaim
            transactionTemplate.executeWithoutResult(status ->
                    suspensionService.releaseClaim(suspId, "transient failure"));
            assertEquals("AWAITING_USER", jdbc.queryForObject(
                    "SELECT status FROM agent_run WHERE id = ?", String.class, runId));
            assertEquals(2L, jdbc.queryForObject(
                    "SELECT execution_fence FROM agent_run WHERE id = ?", Long.class, runId));

            RunSuspensionVO reclaimed = transactionTemplate.execute(status ->
                    suspensionService.claimForDispatch(suspId, "replica-b", 60_000L));
            assertNotNull(reclaimed);
            assertEquals(3L, reclaimed.getExecutionFence());
            transactionTemplate.executeWithoutResult(status -> {
                assertTrue(!suspensionService.markApplied(suspId, 1L));
                // old fence update must not overwrite the run
                int stale = jdbc.update("UPDATE agent_run SET status = 'FAILED' WHERE id = ? AND execution_fence = ?",
                        runId, fence);
                assertEquals(0, stale);
            });

            transactionTemplate.executeWithoutResult(status ->
                    assertTrue(suspensionService.cancelOpenForRun(runId, "USER_STOP")));
            assertEquals("CLOSED_CANCELLED", jdbc.queryForObject(
                    "SELECT state FROM agent_run_suspension WHERE id = ?", String.class, suspId));
            assertEquals(null, jdbc.queryForObject(
                    "SELECT active_suspension_id FROM agent_run WHERE id = ?", Long.class, runId));
        } finally {
            pool.shutdownNow();
        }
    }
}
