package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.metadata.TableFieldInfo;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.config.AgentRuntimeProperties;
import com.buukle.agent.common.constant.PendingWaitKind;
import com.buukle.agent.common.value.KeyedList;
import com.buukle.agent.common.value.KeyedValue;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentPendingWait;
import com.buukle.agent.instance.domain.AgentRun;
import com.buukle.agent.instance.domain.vo.RunUsageVO;
import com.buukle.agent.instance.dtvo.dto.CreateRunDTO;
import com.buukle.agent.instance.dtvo.vo.ClarificationVO;
import com.buukle.agent.instance.dtvo.vo.PendingWaitVO;
import com.buukle.agent.instance.dtvo.vo.RunReasoningBatchVO;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.repository.AgentLlmInteractionRecordMapper;
import com.buukle.agent.instance.repository.RunMapper;
import com.buukle.agent.instance.service.ClarificationService;
import com.buukle.agent.instance.service.converter.RunConverter;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.runtime.kernel.constants.ChatClarification;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import com.baomidou.mybatisplus.extension.conditions.query.LambdaQueryChainWrapper;
import com.baomidou.mybatisplus.extension.conditions.update.LambdaUpdateChainWrapper;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RunServiceImplTest {

    @Mock
    RunMapper runMapper;
    @Mock
    ClarificationService clarificationService;
    @Mock
    AgentLlmInteractionRecordMapper interactionMapper;
    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    AgentRuntimeProperties agentRuntimeProperties;

    RunServiceImpl service;
    LambdaQueryChainWrapper<AgentRun> queryChain;
    LambdaUpdateChainWrapper<AgentRun> updateChain;

    @BeforeAll
    static void initCache() {
        MapperBuilderAssistant assistant = new MapperBuilderAssistant(new MybatisConfiguration(), "fixture");
        TableInfoHelper.initTableInfo(assistant, AgentRun.class);
        TableInfoHelper.initTableInfo(assistant, AgentPendingWait.class);
    }

    private static <T> T chainMock(Class<T> type) {
        return mock(type, invocation -> {
            String method = invocation.getMethod().getName();
            if (java.util.Set.of("one", "list", "count", "page", "update", "exists").contains(method)) {
                return org.mockito.Answers.RETURNS_DEFAULTS.answer(invocation);
            }
            Class<?> returnType = invocation.getMethod().getReturnType();
            if (returnType.isInstance(invocation.getMock())) {
                return invocation.getMock();
            }
            return org.mockito.Answers.RETURNS_DEFAULTS.answer(invocation);
        });
    }

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        service = spy(new RunServiceImpl(new RunConverter(), clarificationService, interactionMapper,
                pendingWaitSpi, agentRuntimeProperties));
        ReflectionTestUtils.setField(service, "baseMapper", runMapper);
        queryChain = chainMock(LambdaQueryChainWrapper.class);
        updateChain = chainMock(LambdaUpdateChainWrapper.class);
        lenient().doReturn(queryChain).when(service).lambdaQuery();
        lenient().doReturn(updateChain).when(service).lambdaUpdate();
    }

    @SuppressWarnings("unchecked")
    private void stubSelectPredicate() {
        when(queryChain.select(any(Class.class), any(java.util.function.Predicate.class))).thenAnswer(inv -> {
            java.util.function.Predicate<TableFieldInfo> predicate = inv.getArgument(1);
            TableFieldInfo reasoning = mock(TableFieldInfo.class);
            when(reasoning.getProperty()).thenReturn("reasoning");
            predicate.test(reasoning);
            TableFieldInfo other = mock(TableFieldInfo.class);
            when(other.getProperty()).thenReturn("status");
            predicate.test(other);
            return queryChain;
        });
    }

    private AgentRun run(long id, String status) {
        AgentRun run = new AgentRun();
        run.setId(id);
        run.setSessionId(1L);
        run.setStatus(status);
        run.setUserMessage("hello");
        run.setCreatedAt(LocalDateTime.now());
        run.setUpdatedAt(LocalDateTime.now());
        return run;
    }

    @Test
    void createRun_assignsFenceZeroOrKeepsExistingFence() {
        when(runMapper.insert(any(AgentRun.class))).thenAnswer(inv -> {
            AgentRun r = inv.getArgument(0);
            r.setId(1L);
            return 1;
        });
        CreateRunDTO dto = new CreateRunDTO();
        dto.setSessionId(1L);
        dto.setUserMessage("hi");
        dto.setNoClarification(true);

        RunVO vo = service.createRun(dto);

        assertEquals(1L, vo.getId());
        assertEquals(0L, vo.getExecutionFence());
        assertTrue(vo.getNoClarification());

        RunConverter converter = mock(RunConverter.class);
        RunServiceImpl custom = new RunServiceImpl(converter, clarificationService, interactionMapper,
                pendingWaitSpi, agentRuntimeProperties);
        ReflectionTestUtils.setField(custom, "baseMapper", runMapper);
        AgentRun fenced = run(2L, "PENDING");
        fenced.setExecutionFence(5L);
        RunVO fencedVo = new RunVO();
        fencedVo.setExecutionFence(5L);
        when(converter.toDO(any(CreateRunDTO.class))).thenReturn(fenced);
        when(converter.toVO(fenced)).thenReturn(fencedVo);
        assertEquals(5L, custom.createRun(dto).getExecutionFence());
    }

    @Test
    void getRunAndGetRunMeta_fillRetryStateBranches() {
        assertThrows(BizException.class, () -> service.getRun(404L));

        AgentRun waiting = run(2L, "WAITING");
        waiting.setWaitKind(PendingWaitKind.LLM_RETRY);
        when(runMapper.selectById(2L)).thenReturn(waiting);
        PendingWaitVO retry = new PendingWaitVO();
        retry.setKind(PendingWaitKind.LLM_RETRY);
        retry.setAttempts(2);
        retry.setWakeAt(LocalDateTime.now());
        retry.setReason("busy");
        retry.setErrorStatus(503);
        retry.setLastError("err");
        when(pendingWaitSpi.listPendingByRunId(2L)).thenReturn(List.of(retry));
        AgentRuntimeProperties.RunnerConfig runnerCfg = mock(AgentRuntimeProperties.RunnerConfig.class);
        when(agentRuntimeProperties.getRunner()).thenReturn(runnerCfg);
        when(runnerCfg.getLlmRetryLadder()).thenReturn(List.of(
                Duration.ofSeconds(1), Duration.ofSeconds(2), Duration.ofSeconds(3)));

        RunVO vo = service.getRun(2L);
        assertEquals(2, vo.getRetryAttempt());
        assertEquals(3, vo.getRetryMax());
        assertEquals("busy", vo.getRetryHint());
        assertEquals(503, vo.getRetryHttpStatus());

        when(pendingWaitSpi.listPendingByRunId(2L)).thenReturn(null);
        assertNull(service.getRun(2L).getRetryAttempt());
        when(pendingWaitSpi.listPendingByRunId(2L)).thenReturn(List.of(new PendingWaitVO()));
        assertNull(service.getRun(2L).getRetryAttempt());
        PendingWaitVO noWake = new PendingWaitVO();
        noWake.setKind(PendingWaitKind.LLM_RETRY);
        when(pendingWaitSpi.listPendingByRunId(2L)).thenReturn(List.of(noWake));
        assertNull(service.getRun(2L).getNextRetryAt());

        assertNull(service.getRunMeta(null));
        stubSelectPredicate();
        when(queryChain.one()).thenReturn(null);
        assertNull(service.getRunMeta(3L));
        when(queryChain.one()).thenReturn(waiting);
        assertNotNull(service.getRunMeta(3L));
    }

    @Test
    void findActiveRunAndStaleQueriesAndExists() {
        when(queryChain.one()).thenReturn(run(1L, "RUNNING"));
        assertNotNull(service.findActiveRun(1L));
        when(queryChain.one()).thenReturn(null);
        assertNull(service.findActiveRun(1L));

        LocalDateTime now = LocalDateTime.now();
        assertTrue(service.findStaleByStatus(null, now, 1).isEmpty());
        assertTrue(service.findStaleByStatus("WAITING", null, 1).isEmpty());
        when(queryChain.list()).thenReturn(List.of(run(2L, "WAITING")));
        assertEquals(1, service.findStaleByStatus("WAITING", now, 0).size());

        assertTrue(service.findStaleRunIdsByStatus(null, now, 1).isEmpty());
        assertTrue(service.findStaleRunIdsByStatus("WAITING", null, 1).isEmpty());
        assertEquals(List.of(2L), service.findStaleRunIdsByStatus("WAITING", now, 1));

        assertFalse(service.existsRunAfterId(null, 1L));
        assertFalse(service.existsRunAfterId(1L, null));
        when(queryChain.count()).thenReturn(0L);
        assertFalse(service.existsRunAfterId(1L, 2L));
        when(queryChain.count()).thenReturn(2L);
        assertTrue(service.existsRunAfterId(1L, 2L));
    }

    @Test
    void updateRun_fencedAndUnfencedBranches() {
        service.updateRun(null);
        RunVO noId = new RunVO();
        service.updateRun(noId);
        verify(runMapper, never()).update(any(AgentRun.class), any());

        AgentRun entity = run(1L, "RUNNING");
        when(runMapper.update(any(AgentRun.class), any(LambdaUpdateWrapper.class))).thenReturn(1, 0);
        RunVO fenced = new RunVO();
        fenced.setId(1L);
        fenced.setExecutionFence(2L);
        fenced.setStatus("RUNNING");
        service.updateRun(fenced);
        verify(runMapper, times(1)).update(any(AgentRun.class), any(LambdaUpdateWrapper.class));
        service.updateRun(fenced);
        verify(runMapper, times(2)).update(any(AgentRun.class), any(LambdaUpdateWrapper.class));

        RunVO unfenced = new RunVO();
        unfenced.setId(1L);
        service.updateRun(unfenced);
        verify(runMapper).updateById(any(AgentRun.class));
    }

    @Test
    void resetRetryStateAndMarkRunningAndFenceAndWaiting() {
        when(updateChain.update()).thenReturn(true);
        assertFalse(service.resetRetryState(null));
        assertTrue(service.resetRetryState(1L));

        assertFalse(service.markRunning(null, 1, 2));
        assertTrue(service.markRunning(1L, 1, 2));
        assertTrue(service.markRunning(1L, 1, 2, 3L));

        assertFalse(service.isExecutionFenceCurrent(null, 1L));
        assertTrue(service.isExecutionFenceCurrent(1L, null));
        when(queryChain.count()).thenReturn(1L, 0L);
        assertTrue(service.isExecutionFenceCurrent(1L, 3L));
        assertFalse(service.isExecutionFenceCurrent(1L, 3L));

        assertFalse(service.markWaitingForRetry(null, 1));
        assertTrue(service.markWaitingForRetry(1L, 1));
        assertTrue(service.markWaitingForRetry(1L, 1, 3L));
    }

    @Test
    void statusUpdateCancelAndCancellingBranches() {
        when(updateChain.update()).thenReturn(true);
        assertFalse(service.updateStatusIfActive(null, "RUNNING"));
        assertFalse(service.updateStatusIfActive(1L, null));
        assertTrue(service.updateStatusIfActive(1L, "RUNNING"));
        assertFalse(service.cancelIfActive(null));
        assertTrue(service.cancelIfActive(1L));
        assertFalse(service.markCancelling(null));
        assertTrue(service.markCancelling(1L));
        assertEquals(0, service.finalizeStaleCancelling(null));
        assertEquals(1, service.finalizeStaleCancelling(LocalDateTime.now()));
        when(updateChain.update()).thenReturn(false);
        assertEquals(0, service.finalizeStaleCancelling(LocalDateTime.now()));
    }

    @Test
    void listRunsAfterIdAndUsageSummaryAndReasoningBatch() {
        stubSelectPredicate();
        when(queryChain.list()).thenReturn(List.of(run(2L, "WAITING")));
        assertEquals(1, service.listRunsBySessionAfterId(1L, 0L).size());

        RunUsageVO usage = RunUsageVO.empty(1L);
        when(interactionMapper.getRunUsage(1L)).thenReturn(usage);
        assertEquals(usage, service.usageSummary(1L));
        when(interactionMapper.getRunUsage(2L)).thenReturn(null);
        assertNotNull(service.usageSummary(2L));

        RunReasoningBatchVO empty = service.findReasoningBatch(null);
        assertTrue(empty.isEmpty());
        assertTrue(service.findReasoningBatch(List.of()).isEmpty());
        AgentRun withReasoning = run(3L, "COMPLETED");
        withReasoning.setReasoning("think");
        when(queryChain.list()).thenReturn(List.of(withReasoning));
        assertEquals("think", service.findReasoningBatch(List.of(3L)).get(3L));
        AgentRun noReasoning = run(4L, "COMPLETED");
        when(queryChain.list()).thenReturn(List.of(noReasoning));
        assertTrue(service.findReasoningBatch(List.of(4L)).isEmpty());
    }

    @Test
    void getMessageHistory_branches() {
        AgentRun r = run(5L, "COMPLETED");
        assertNull(service.getMessageHistory(1L, "next", null).runId());

        lenient().when(queryChain.one()).thenReturn(r);
        lenient().when(queryChain.count()).thenReturn(1L);
        assertEquals(5L, service.getMessageHistory(1L, "prev", 6L).runId());
        assertEquals(5L, service.getMessageHistory(1L, "next", 4L).runId());
        assertEquals(5L, service.getMessageHistory(1L, null, null).runId());
        assertTrue(service.getMessageHistory(1L, null, null).hasMore());

        when(queryChain.one()).thenReturn(null);
        assertNull(service.getMessageHistory(1L, "prev", 6L).runId());
        assertNull(service.getMessageHistory(1L, null, null).runId());
        when(queryChain.count()).thenReturn(0L);
        when(queryChain.one()).thenReturn(r);
        assertFalse(service.getMessageHistory(1L, null, null).hasMore());
        assertFalse(service.getMessageHistory(1L, "next", 4L).hasMore());
    }

    @Test
    void pageRunsBySession_handlesEmptyAndPopulatedPages() {
        stubSelectPredicate();
        Page<AgentRun> emptyPage = new Page<>(1, 10);
        emptyPage.setRecords(List.of());
        when(queryChain.page(any(IPage.class))).thenReturn(emptyPage);
        assertTrue(service.pageRunsBySession(1L, null, 1, 10).getRecords().isEmpty());
        assertTrue(service.pageRunsBySession(1L, "   ", 1, 10).getRecords().isEmpty());

        AgentRun first = run(11L, "COMPLETED");
        first.setUserMessage(ChatClarification.CLARIFICATION_RESUME_PREFIX + "answer");
        AgentRun second = run(12L, "WAITING");
        second.setWaitKind(PendingWaitKind.LLM_RETRY);
        AgentRun third = run(13L, "COMPLETED");
        third.setUserMessage(null);
        Page<AgentRun> populated = new Page<>(1, 10);
        populated.setRecords(List.of(first, second, third));
        when(queryChain.page(any(IPage.class))).thenReturn(populated);
        ClarificationVO clarification = new ClarificationVO();
        clarification.setId(1L);
        when(clarificationService.mapByRunIdList(any()))
                .thenReturn(KeyedList.<Long, List<ClarificationVO>>fromEntries(
                        List.of(new KeyedValue<>(11L, List.of(clarification)),
                                new KeyedValue<>(13L, List.of()))));
        RunUsageVO usage = RunUsageVO.empty(11L);
        when(interactionMapper.sumUsageByRunIds(any())).thenReturn(List.of(usage));
        when(pendingWaitSpi.listPendingByRunId(12L)).thenReturn(List.of());

        IPage<RunVO> page = service.pageRunsBySession(1L, "hello", 1, 10);

        assertEquals(3, page.getRecords().size());
        RunVO v1 = page.getRecords().get(0);
        assertTrue(v1.isClarificationResponse());
        assertEquals("answer", v1.getUserMessage());
        assertEquals(List.of(clarification), v1.getClarifications());
        assertEquals(usage, v1.getUsageSummary());
        assertEquals(12L, page.getRecords().get(1).getId());
        assertNull(page.getRecords().get(2).getClarifications());
    }
}