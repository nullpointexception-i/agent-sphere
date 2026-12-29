package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.constant.RunSuspensionConstants;
import com.buukle.agent.instance.domain.AgentPendingWait;
import com.buukle.agent.instance.domain.AgentRun;
import com.buukle.agent.instance.domain.AgentRunSuspension;
import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.repository.AgentPendingWaitMapper;
import com.buukle.agent.instance.repository.AgentRunSuspensionMapper;
import com.buukle.agent.instance.repository.RunMapper;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DuplicateKeyException;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RunSuspensionServiceImplTest {

    @Mock
    AgentRunSuspensionMapper suspensionMapper;
    @Mock
    RunMapper runMapper;
    @Mock
    AgentPendingWaitMapper waitMapper;

    RunSuspensionServiceImpl service;

    @BeforeAll
    static void initMybatisLambdaCache() {
        MapperBuilderAssistant assistant = new MapperBuilderAssistant(new MybatisConfiguration(), "fixture");
        TableInfoHelper.initTableInfo(assistant, AgentRunSuspension.class);
        TableInfoHelper.initTableInfo(assistant, AgentRun.class);
        TableInfoHelper.initTableInfo(assistant, AgentPendingWait.class);
    }

    @BeforeEach
    void setUp() {
        service = new RunSuspensionServiceImpl(suspensionMapper, runMapper, waitMapper);
    }

    private static AgentRunSuspension susp(long id, String state, String joinPolicy) {
        AgentRunSuspension s = new AgentRunSuspension();
        s.setId(id);
        s.setSessionId(1L);
        s.setRunId(9L);
        s.setState(state);
        s.setKind(RunSuspensionConstants.KIND_WAIT);
        s.setJoinPolicy(joinPolicy);
        s.setVersion(0L);
        return s;
    }

    private static AgentRunSuspension parked(long id, String joinPolicy) {
        return susp(id, RunSuspensionConstants.STATE_PARKED, joinPolicy);
    }

    private static AgentPendingWait condition(long id, String kind, String status) {
        AgentPendingWait w = new AgentPendingWait();
        w.setId(id);
        w.setKind(kind);
        w.setStatus(status);
        return w;
    }

    private void stubSuccessfulClaim() {
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        AgentRun run = new AgentRun();
        run.setId(9L);
        run.setExecutionFence(4L);
        when(runMapper.selectById(9L)).thenReturn(run);
    }

    @Test
    void getById_handlesNullMissingAndPresent() {
        assertNull(service.getById(null));
        when(suspensionMapper.selectById(5L)).thenReturn(null);
        assertNull(service.getById(5L));
        AgentRunSuspension row = susp(6L, RunSuspensionConstants.STATE_PARKED, RunSuspensionConstants.JOIN_ALL);
        row.setGeneration(2L);
        row.setLoopNo(3);
        row.setResumeAction("A");
        row.setTriggerWaitId(11L);
        row.setResumePayload("p");
        row.setResumeResultRef("r");
        row.setLeaseOwner("owner");
        row.setLeaseUntil(LocalDateTime.now());
        row.setAttempts(1);
        row.setLastError("e");
        row.setCloseReason("c");
        when(suspensionMapper.selectById(6L)).thenReturn(row);

        RunSuspensionVO vo = service.getById(6L);

        assertNotNull(vo);
        assertEquals(6L, vo.getId());
        assertEquals(RunSuspensionConstants.JOIN_ALL, vo.getJoinPolicy());
        assertEquals(11L, vo.getTriggerWaitId());
        assertEquals("owner", vo.getLeaseOwner());
    }

    @Test
    void findOpenByRunId_handlesNullMissingAndPresent() {
        assertNull(service.findOpenByRunId(null));
        when(suspensionMapper.selectOne(any())).thenReturn(null);
        assertNull(service.findOpenByRunId(9L));
        when(suspensionMapper.selectOne(any())).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ANY));
        assertNotNull(service.findOpenByRunId(9L));
    }

    @Test
    void getOrCreatePreparing_returnsNullForNullRunId() {
        assertNull(service.getOrCreatePreparing(1L, null, "WAIT", "A", null));
    }

    @Test
    void getOrCreatePreparing_reusesExistingAndUpgradesAnyToAllOnlyOnce() {
        AgentRunSuspension existing = susp(21L, RunSuspensionConstants.STATE_PREPARING, RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectOne(any())).thenReturn(existing);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        Long id = service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, 2, RunSuspensionConstants.JOIN_ALL);

        assertEquals(21L, id);
        verify(suspensionMapper, times(1)).update(any(), any(LambdaUpdateWrapper.class));

        AgentRunSuspension alreadyAll = susp(22L, RunSuspensionConstants.STATE_PREPARING, RunSuspensionConstants.JOIN_ALL);
        when(suspensionMapper.selectOne(any())).thenReturn(alreadyAll);
        Long id2 = service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, null, RunSuspensionConstants.JOIN_ALL);
        assertEquals(22L, id2);
        verify(suspensionMapper, times(1)).update(any(), any(LambdaUpdateWrapper.class));

        when(suspensionMapper.selectOne(any())).thenReturn(existing);
        Long id3 = service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, null);
        assertEquals(21L, id3);
    }

    @Test
    void getOrCreatePreparing_closesStaleParkedBatchBeforeOpeningNewOne() {
        AgentRunSuspension stale = parked(41L, RunSuspensionConstants.JOIN_ANY);
        stale.setState(RunSuspensionConstants.STATE_PARKED);
        when(suspensionMapper.selectOne(any())).thenReturn(stale);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(suspensionMapper.insert(any(AgentRunSuspension.class))).thenAnswer(inv -> {
            AgentRunSuspension s = inv.getArgument(0);
            s.setId(42L);
            return 1;
        });

        Long id = service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_CLARIFICATION,
                RunSuspensionConstants.ACTION_CLARIFICATION, 3, RunSuspensionConstants.JOIN_ALL);

        assertEquals(42L, id);
        verify(suspensionMapper).update(any(), any(LambdaUpdateWrapper.class));
        verify(runMapper).update(any(), any(LambdaUpdateWrapper.class));
        verify(waitMapper).update(any(), any(LambdaUpdateWrapper.class));
        ArgumentCaptor<AgentRunSuspension> captor = ArgumentCaptor.forClass(AgentRunSuspension.class);
        verify(suspensionMapper).insert(captor.capture());
        assertEquals(RunSuspensionConstants.STATE_PREPARING, captor.getValue().getState());
        assertEquals(RunSuspensionConstants.JOIN_ALL, captor.getValue().getJoinPolicy());
    }

    @Test
    void getOrCreatePreparing_insertsUsingProvidedLoopNo() {
        when(suspensionMapper.selectOne(any())).thenReturn(null);
        when(suspensionMapper.insert(any(AgentRunSuspension.class))).thenAnswer(inv -> {
            AgentRunSuspension s = inv.getArgument(0);
            s.setId(31L);
            return 1;
        });

        Long id = service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, 5, RunSuspensionConstants.JOIN_ALL);

        assertEquals(31L, id);
        ArgumentCaptor<AgentRunSuspension> captor = ArgumentCaptor.forClass(AgentRunSuspension.class);
        verify(suspensionMapper).insert(captor.capture());
        assertEquals(5, captor.getValue().getLoopNo());
        assertEquals(RunSuspensionConstants.JOIN_ALL, captor.getValue().getJoinPolicy());
        verify(runMapper, never()).selectById(anyLong());
    }

    @Test
    void getOrCreatePreparing_resolvesLoopFromRunOrDefaultsToZero() {
        when(suspensionMapper.selectOne(any())).thenReturn(null);
        when(suspensionMapper.insert(any(AgentRunSuspension.class))).thenAnswer(inv -> {
            AgentRunSuspension s = inv.getArgument(0);
            s.setId(32L);
            return 1;
        });
        AgentRun run = new AgentRun();
        run.setLoopCount(7);
        when(runMapper.selectById(9L)).thenReturn(run);

        service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, null);
        ArgumentCaptor<AgentRunSuspension> captor = ArgumentCaptor.forClass(AgentRunSuspension.class);
        verify(suspensionMapper).insert(captor.capture());
        assertEquals(7, captor.getValue().getLoopNo());
        assertEquals(RunSuspensionConstants.JOIN_ANY, captor.getValue().getJoinPolicy());

        when(suspensionMapper.selectOne(any())).thenReturn(null);
        when(runMapper.selectById(9L)).thenReturn(null);
        service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, null);
        captor = ArgumentCaptor.forClass(AgentRunSuspension.class);
        verify(suspensionMapper, times(2)).insert(captor.capture());
        assertEquals(0, captor.getAllValues().get(1).getLoopNo());

        when(suspensionMapper.selectOne(any())).thenReturn(null);
        when(runMapper.selectById(9L)).thenReturn(new AgentRun());
        service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, null);
    }

    @Test
    void getOrCreatePreparing_handlesDuplicateKeyRace() {
        when(suspensionMapper.selectOne(any())).thenReturn(null);
        when(suspensionMapper.insert(any(AgentRunSuspension.class))).thenThrow(new DuplicateKeyException("dup"));
        AgentRunSuspension raced = parked(41L, RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectOne(any())).thenReturn(null, raced);

        assertEquals(41L, service.getOrCreatePreparing(1L, 9L, "WAIT", "A", 1));

        when(suspensionMapper.selectOne(any())).thenReturn(null);
        when(suspensionMapper.insert(any(AgentRunSuspension.class))).thenThrow(new DuplicateKeyException("dup"));
        when(suspensionMapper.selectOne(any())).thenReturn(null, (AgentRunSuspension) null);
        assertNull(service.getOrCreatePreparing(1L, 9L, "WAIT", "A", 1));
    }

    @Test
    void markParked_returnsNullWhenNoSuspensionOrConcurrentUpdateLost() {
        when(suspensionMapper.selectOne(any())).thenReturn(null);
        assertNull(service.markParked(1L, 9L, 1, "WAITING"));

        when(suspensionMapper.selectOne(any())).thenReturn(susp(3L, RunSuspensionConstants.STATE_PREPARING,
                RunSuspensionConstants.JOIN_ANY));
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertNull(service.markParked(1L, 9L, 1, "WAITING"));
    }

    @Test
    void markParked_successAndCancelledRunClosePath() {
        AgentRunSuspension s = susp(3L, RunSuspensionConstants.STATE_PREPARING, RunSuspensionConstants.JOIN_ANY);
        s.setVersion(null);
        when(suspensionMapper.selectOne(any())).thenReturn(s);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertEquals(3L, service.markParked(1L, 9L, 2, "WAITING"));
        verify(waitMapper, never()).update(any(), any(LambdaUpdateWrapper.class));

        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1, 1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertNull(service.markParked(1L, 9L, 2, "WAITING"));
        verify(waitMapper).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void claimForDispatch_anyPolicyClaimsFirstReadyCondition() {
        AgentRunSuspension waiting = parked(3L, RunSuspensionConstants.JOIN_ANY);
        waiting.setAttempts(2);
        waiting.setVersion(null);
        when(suspensionMapper.selectById(3L)).thenReturn(waiting);
        when(waitMapper.selectList(any())).thenReturn(List.of(condition(11L, WaitConstants.KIND_WAIT,
                WaitConstants.READY_STATUS)));
        stubSuccessfulClaim();

        RunSuspensionVO claimed = service.claimForDispatch(3L, "replica", 60_000L);

        assertNotNull(claimed);
        assertEquals(11L, claimed.getTriggerWaitId());
        assertEquals(4L, claimed.getExecutionFence());
        verify(runMapper).selectById(9L);
    }

    @Test
    void claimForDispatch_rejectsNullMissingNotParkedAndNoReady() {
        assertNull(service.claimForDispatch(null, "r", 1000));
        when(suspensionMapper.selectById(3L)).thenReturn(null);
        assertNull(service.claimForDispatch(3L, "r", 1000));
        when(suspensionMapper.selectById(4L)).thenReturn(susp(4L, RunSuspensionConstants.STATE_PREPARING,
                RunSuspensionConstants.JOIN_ANY));
        assertNull(service.claimForDispatch(4L, "r", 1000));

        when(suspensionMapper.selectById(5L)).thenReturn(parked(5L, RunSuspensionConstants.JOIN_ANY));
        when(waitMapper.selectList(any())).thenReturn(List.of());
        assertNull(service.claimForDispatch(5L, "r", 1000));
    }

    @Test
    void claimForDispatch_allPolicyWaitsWhileAnyConditionIsStillWaiting() {
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ALL));
        when(waitMapper.selectList(any())).thenReturn(List.of(
                condition(11L, WaitConstants.KIND_WAIT, WaitConstants.READY_STATUS),
                condition(12L, WaitConstants.KIND_WAIT, WaitConstants.WAITING_STATUS)));

        assertNull(service.claimForDispatch(3L, "replica", 60_000L));
        verify(suspensionMapper, never()).update(any(), any(LambdaUpdateWrapper.class));
        verify(waitMapper, never()).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void claimForDispatch_allPolicyEdgeCases() {
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ALL));
        when(waitMapper.selectList(any())).thenReturn(List.of());
        assertNull(service.claimForDispatch(3L, "replica", 1000));

        when(waitMapper.selectList(any())).thenReturn(List.of(
                condition(11L, WaitConstants.KIND_WAIT, WaitConstants.CANCELLED_STATUS)));
        assertNull(service.claimForDispatch(3L, "replica", 1000));
    }

    @Test
    void claimForDispatch_allPolicyPrefersUserConditionAsTrigger() {
        when(suspensionMapper.selectById(3L)).thenAnswer(inv -> parked(3L, RunSuspensionConstants.JOIN_ALL));
        when(waitMapper.selectList(any())).thenReturn(List.of(
                condition(11L, WaitConstants.KIND_WAIT, WaitConstants.READY_STATUS),
                condition(12L, WaitConstants.KIND_TOOL_APPROVAL, WaitConstants.READY_STATUS)));
        stubSuccessfulClaim();

        RunSuspensionVO claimed = service.claimForDispatch(3L, "replica", 60_000L);

        assertNotNull(claimed);
        assertEquals(12L, claimed.getTriggerWaitId());

        when(waitMapper.selectList(any())).thenReturn(List.of(
                condition(11L, WaitConstants.KIND_WAIT, WaitConstants.READY_STATUS),
                condition(13L, WaitConstants.KIND_CLARIFICATION, WaitConstants.READY_STATUS)));
        assertEquals(13L, service.claimForDispatch(3L, "replica", 60_000L).getTriggerWaitId());

        when(waitMapper.selectList(any())).thenReturn(List.of(
                condition(11L, WaitConstants.KIND_WAIT, WaitConstants.READY_STATUS)));
        assertNotNull(service.claimForDispatch(3L, "replica", 60_000L));
    }

    @Test
    void claimForDispatch_handlesLostSuspensionAndStaleRun() {
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ANY));
        when(waitMapper.selectList(any())).thenReturn(List.of(condition(11L, WaitConstants.KIND_WAIT,
                WaitConstants.READY_STATUS)));
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertNull(service.claimForDispatch(3L, "r", 1000));

        when(suspensionMapper.selectById(4L)).thenReturn(parked(4L, RunSuspensionConstants.JOIN_ANY));
        when(waitMapper.selectList(any())).thenReturn(List.of(condition(11L, WaitConstants.KIND_WAIT,
                WaitConstants.READY_STATUS)));
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertNull(service.claimForDispatch(4L, "r", 1000));
        verify(waitMapper).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void claimForDispatch_allowsMissingRunAndNullFenceGeneration() {
        AgentRunSuspension s = parked(3L, RunSuspensionConstants.JOIN_ANY);
        s.setAttempts(null);
        when(suspensionMapper.selectById(3L)).thenReturn(s);
        when(waitMapper.selectList(any())).thenReturn(List.of(condition(11L, WaitConstants.KIND_WAIT,
                WaitConstants.READY_STATUS)));
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.selectById(9L)).thenReturn(null);

        RunSuspensionVO claimed = service.claimForDispatch(3L, "r", 1000);
        assertNotNull(claimed);
        assertNull(claimed.getExecutionFence());

        AgentRun noFence = new AgentRun();
        noFence.setId(9L);
        when(runMapper.selectById(9L)).thenReturn(noFence);
        when(waitMapper.selectList(any())).thenReturn(List.of(condition(11L, WaitConstants.KIND_WAIT,
                WaitConstants.READY_STATUS)));
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ANY));
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertNotNull(service.claimForDispatch(3L, "r", 1000));
    }

    @Test
    void markApplied_guardsAndFailurePaths() {
        assertFalse(service.markApplied(null, 1L));
        when(suspensionMapper.selectById(3L)).thenReturn(null);
        assertFalse(service.markApplied(3L, 1L));
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ANY));
        assertFalse(service.markApplied(3L, 1L));

        AgentRunSuspension claimed = susp(4L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectById(4L)).thenReturn(claimed);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertFalse(service.markApplied(4L, 1L));

        claimed.setTriggerWaitId(11L);
        when(suspensionMapper.selectById(4L)).thenReturn(claimed);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertThrows(IllegalStateException.class, () -> service.markApplied(4L, 1L));
    }

    @Test
    void markApplied_allPolicyConsumesReadySiblings() {
        AgentRunSuspension susp = parked(3L, RunSuspensionConstants.JOIN_ALL);
        susp.setState(RunSuspensionConstants.STATE_CLAIMED);
        susp.setTriggerWaitId(11L);
        when(suspensionMapper.selectById(3L)).thenReturn(susp);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        assertTrue(service.markApplied(3L, 4L));

        // trigger consumed + ready siblings consumed + leftover waiting superseded
        verify(waitMapper, times(3)).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void markApplied_allPolicyWithoutTriggerAndAnyPolicyWithoutTrigger() {
        AgentRunSuspension allNoTrigger = susp(5L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ALL);
        when(suspensionMapper.selectById(5L)).thenReturn(allNoTrigger);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertTrue(service.markApplied(5L, 4L));
        verify(waitMapper, times(2)).update(any(), any(LambdaUpdateWrapper.class));

        AgentRunSuspension anyNoTrigger = susp(6L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectById(6L)).thenReturn(anyNoTrigger);
        assertTrue(service.markApplied(6L, 4L));
    }

    @Test
    void markApplied_anyPolicyWithTrigger() {
        AgentRunSuspension anyWithTrigger = susp(7L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        anyWithTrigger.setTriggerWaitId(11L);
        when(suspensionMapper.selectById(7L)).thenReturn(anyWithTrigger);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        assertTrue(service.markApplied(7L, 4L));
        verify(waitMapper, times(2)).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void renewClaim_extendsLeaseOnlyForClaimedSuspension() {
        AgentRunSuspension claimed = susp(3L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectById(3L)).thenReturn(claimed);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        assertTrue(service.renewClaim(3L, 300_000L));
        verify(runMapper).update(any(), any(LambdaUpdateWrapper.class));

        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertFalse(service.renewClaim(3L, 300_000L));

        AgentRunSuspension closed = susp(4L, RunSuspensionConstants.STATE_CLOSED_RESUMED,
                RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectById(4L)).thenReturn(closed);
        assertFalse(service.renewClaim(4L, 300_000L));
        assertFalse(service.renewClaim(null, 300_000L));
        assertFalse(service.renewClaim(3L, 0));
        when(suspensionMapper.selectById(5L)).thenReturn(null);
        assertFalse(service.renewClaim(5L, 100));
    }

    @Test
    void releaseClaim_guardsAndParkedRetryPaths() {
        assertFalse(service.releaseClaim(null, "x"));
        when(suspensionMapper.selectById(3L)).thenReturn(null);
        assertFalse(service.releaseClaim(3L, "x"));
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ANY));
        assertFalse(service.releaseClaim(3L, "x"));

        AgentRunSuspension claimed = susp(4L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        claimed.setAttempts(null);
        when(suspensionMapper.selectById(4L)).thenReturn(claimed);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        assertTrue(service.releaseClaim(4L, null));
        verify(runMapper).update(any(), any(LambdaUpdateWrapper.class));

        AgentRunSuspension clarification = susp(5L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        clarification.setKind(RunSuspensionConstants.KIND_CLARIFICATION);
        clarification.setAttempts(1);
        when(suspensionMapper.selectById(5L)).thenReturn(clarification);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertTrue(service.releaseClaim(5L, "x".repeat(600)));
        verify(runMapper, times(2)).update(any(), any(LambdaUpdateWrapper.class));

        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(0);
        assertFalse(service.releaseClaim(5L, "x"));
    }

    @Test
    void releaseClaim_toolApprovalAndExhaustedAttempts() {
        AgentRunSuspension approval = susp(6L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        approval.setKind(RunSuspensionConstants.KIND_TOOL_APPROVAL);
        approval.setAttempts(1);
        when(suspensionMapper.selectById(6L)).thenReturn(approval);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertTrue(service.releaseClaim(6L, "fail"));
        verify(waitMapper, never()).update(any(), any(LambdaUpdateWrapper.class));

        AgentRunSuspension exhausted = susp(7L, RunSuspensionConstants.STATE_CLAIMED,
                RunSuspensionConstants.JOIN_ANY);
        exhausted.setAttempts(RunSuspensionConstants.MAX_DISPATCH_ATTEMPTS);
        when(suspensionMapper.selectById(7L)).thenReturn(exhausted);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        assertTrue(service.releaseClaim(7L, null));
        verify(waitMapper).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void cancelOpenForRun_guardsAndTruncatesReason() {
        assertFalse(service.cancelOpenForRun(null, "x"));
        when(suspensionMapper.selectOne(any())).thenReturn(null);
        assertFalse(service.cancelOpenForRun(9L, "x"));

        AgentRunSuspension open = parked(3L, RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectOne(any())).thenReturn(open);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(runMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);
        when(waitMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        assertTrue(service.cancelOpenForRun(9L, null));
        assertTrue(service.cancelOpenForRun(9L, "short"));
        assertTrue(service.cancelOpenForRun(9L, "r".repeat(400)));
        verify(waitMapper, times(3)).update(any(), any(LambdaUpdateWrapper.class));
    }

    @Test
    void listDispatchableAndExpiredClaims_branchCoverage() {
        when(suspensionMapper.selectList(any())).thenReturn(List.of(
                parked(3L, RunSuspensionConstants.JOIN_ANY)));
        assertFalse(service.listDispatchable(0).isEmpty());
        assertFalse(service.listDispatchable(5).isEmpty());
        when(suspensionMapper.selectList(any())).thenReturn(List.of());
        assertTrue(service.listDispatchable(5).isEmpty());

        assertTrue(service.listExpiredClaims(null, 10).isEmpty());
        when(suspensionMapper.selectList(any())).thenReturn(List.of(
                susp(4L, RunSuspensionConstants.STATE_CLAIMED, RunSuspensionConstants.JOIN_ANY)));
        assertFalse(service.listExpiredClaims(LocalDateTime.now(), -1).isEmpty());
    }
}
