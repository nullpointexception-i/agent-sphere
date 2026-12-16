package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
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
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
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

    private static AgentRunSuspension parked(long id, String joinPolicy) {
        AgentRunSuspension s = new AgentRunSuspension();
        s.setId(id);
        s.setSessionId(1L);
        s.setRunId(9L);
        s.setState(RunSuspensionConstants.STATE_PARKED);
        s.setKind(RunSuspensionConstants.KIND_WAIT);
        s.setJoinPolicy(joinPolicy);
        s.setVersion(0L);
        return s;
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
    void claimForDispatch_anyPolicyClaimsFirstReadyCondition() {
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ANY));
        when(waitMapper.selectList(any())).thenReturn(List.of(condition(11L, WaitConstants.KIND_WAIT,
                WaitConstants.READY_STATUS)));
        stubSuccessfulClaim();

        RunSuspensionVO claimed = service.claimForDispatch(3L, "replica", 60_000L);

        assertNotNull(claimed);
        assertEquals(11L, claimed.getTriggerWaitId());
        assertEquals(4L, claimed.getExecutionFence());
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
    void claimForDispatch_allPolicyPrefersUserConditionAsTrigger() {
        when(suspensionMapper.selectById(3L)).thenReturn(parked(3L, RunSuspensionConstants.JOIN_ALL));
        when(waitMapper.selectList(any())).thenReturn(List.of(
                condition(11L, WaitConstants.KIND_WAIT, WaitConstants.READY_STATUS),
                condition(12L, WaitConstants.KIND_CLARIFICATION, WaitConstants.READY_STATUS)));
        stubSuccessfulClaim();

        RunSuspensionVO claimed = service.claimForDispatch(3L, "replica", 60_000L);

        assertNotNull(claimed);
        assertEquals(12L, claimed.getTriggerWaitId());
    }

    @Test
    void getOrCreatePreparing_upgradesExistingAnyBatchToAll() {
        AgentRunSuspension existing = new AgentRunSuspension();
        existing.setId(21L);
        existing.setState(RunSuspensionConstants.STATE_PREPARING);
        existing.setJoinPolicy(RunSuspensionConstants.JOIN_ANY);
        when(suspensionMapper.selectOne(any())).thenReturn(existing);
        when(suspensionMapper.update(any(), any(LambdaUpdateWrapper.class))).thenReturn(1);

        Long id = service.getOrCreatePreparing(1L, 9L, RunSuspensionConstants.KIND_WAIT,
                RunSuspensionConstants.ACTION_WAIT_TOOL_RESULT, 2, RunSuspensionConstants.JOIN_ALL);

        assertEquals(21L, id);
        verify(suspensionMapper).update(any(), any(LambdaUpdateWrapper.class));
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
    void renewClaim_extendsLeaseOnlyForClaimedSuspension() {
        AgentRunSuspension susp = parked(3L, RunSuspensionConstants.JOIN_ANY);
        susp.setState(RunSuspensionConstants.STATE_CLOSED_RESUMED);
        when(suspensionMapper.selectById(3L)).thenReturn(susp);

        assertFalse(service.renewClaim(3L, 300_000L));
        verify(suspensionMapper, never()).update(any(), any(LambdaUpdateWrapper.class));
    }
}
