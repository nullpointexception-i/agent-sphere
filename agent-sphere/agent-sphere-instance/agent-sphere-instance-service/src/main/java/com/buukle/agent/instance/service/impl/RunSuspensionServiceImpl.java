package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.constant.RunSuspensionConstants;
import com.buukle.agent.instance.dtvo.enums.RunStatus;
import com.buukle.agent.instance.domain.AgentPendingWait;
import com.buukle.agent.instance.domain.AgentRun;
import com.buukle.agent.instance.domain.AgentRunSuspension;
import com.buukle.agent.instance.dtvo.vo.RunSuspensionVO;
import com.buukle.agent.instance.repository.AgentPendingWaitMapper;
import com.buukle.agent.instance.repository.RunMapper;
import com.buukle.agent.instance.repository.AgentRunSuspensionMapper;
import com.buukle.agent.instance.spi.RunSuspensionSpi;
import com.buukle.agent.runtime.kernel.constants.WaitConstants;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class RunSuspensionServiceImpl implements RunSuspensionSpi {

    private final AgentRunSuspensionMapper suspensionMapper;
    private final RunMapper runMapper;
    private final AgentPendingWaitMapper waitMapper;

    private static RunSuspensionVO toVO(AgentRunSuspension r) {
        RunSuspensionVO vo = new RunSuspensionVO();
        vo.setId(r.getId());
        vo.setSessionId(r.getSessionId());
        vo.setRunId(r.getRunId());
        vo.setGeneration(r.getGeneration());
        vo.setLoopNo(r.getLoopNo());
        vo.setKind(r.getKind());
        vo.setResumeAction(r.getResumeAction());
        vo.setJoinPolicy(r.getJoinPolicy());
        vo.setState(r.getState());
        vo.setTriggerWaitId(r.getTriggerWaitId());
        vo.setResumePayload(r.getResumePayload());
        vo.setResumeResultRef(r.getResumeResultRef());
        vo.setLeaseOwner(r.getLeaseOwner());
        vo.setLeaseUntil(r.getLeaseUntil());
        vo.setAttempts(r.getAttempts());
        vo.setLastError(r.getLastError());
        vo.setCloseReason(r.getCloseReason());
        vo.setVersion(r.getVersion());
        return vo;
    }

    @Override
    public RunSuspensionVO getById(Long id) {
        if (id == null) return null;
        AgentRunSuspension row = suspensionMapper.selectById(id);
        return row == null ? null : toVO(row);
    }

    @Override
    public RunSuspensionVO findOpenByRunId(Long runId) {
        if (runId == null) return null;
        AgentRunSuspension row = suspensionMapper.selectOne(new LambdaQueryWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getRunId, runId)
                .in(AgentRunSuspension::getState, List.of(
                        RunSuspensionConstants.STATE_PREPARING,
                        RunSuspensionConstants.STATE_PARKED,
                        RunSuspensionConstants.STATE_CLAIMED))
                .orderByDesc(AgentRunSuspension::getId)
                .last("LIMIT 1"));
        return row == null ? null : toVO(row);
    }

    @Override
    @Transactional
    public Long getOrCreatePreparing(Long sessionId, Long runId, String kind, String resumeAction, Integer loopNo) {
        return getOrCreatePreparing(sessionId, runId, kind, resumeAction, loopNo, RunSuspensionConstants.JOIN_ANY);
    }

    @Override
    @Transactional
    public Long getOrCreatePreparing(Long sessionId, Long runId, String kind, String resumeAction,
                                     Integer loopNo, String joinPolicy) {
        if (runId == null) return null;
        String requestedPolicy = normalizeJoinPolicy(joinPolicy);
        AgentRunSuspension existing = suspensionMapper.selectOne(new LambdaQueryWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getRunId, runId)
                .in(AgentRunSuspension::getState, List.of(
                        RunSuspensionConstants.STATE_PREPARING,
                        RunSuspensionConstants.STATE_PARKED,
                        RunSuspensionConstants.STATE_CLAIMED))
                .orderByDesc(AgentRunSuspension::getId)
                .last("LIMIT 1"));
        if (existing != null) {
            if (RunSuspensionConstants.STATE_PREPARING.equals(existing.getState())) {
                String currentPolicy = normalizeJoinPolicy(existing.getJoinPolicy());
                if (RunSuspensionConstants.JOIN_ALL.equals(requestedPolicy)
                        && !RunSuspensionConstants.JOIN_ALL.equals(currentPolicy)) {
                    suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                            .eq(AgentRunSuspension::getId, existing.getId())
                            .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_PREPARING)
                            .set(AgentRunSuspension::getJoinPolicy, RunSuspensionConstants.JOIN_ALL)
                            .set(AgentRunSuspension::getUpdatedAt, LocalDateTime.now()));
                }
                return existing.getId();
            }
            // A previous batch is still open (normally PARKED) while this run is executing a new
            // suspension tool. It is stale: close it and cancel its conditions before opening a
            // fresh batch, otherwise the unique open-suspension index makes the new tool fail.
            LocalDateTime now = LocalDateTime.now();
            suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                    .eq(AgentRunSuspension::getId, existing.getId())
                    .in(AgentRunSuspension::getState, List.of(
                            RunSuspensionConstants.STATE_PARKED,
                            RunSuspensionConstants.STATE_CLAIMED))
                    .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLOSED_CANCELLED)
                    .set(AgentRunSuspension::getCloseReason, "superseded by new suspension")
                    .set(AgentRunSuspension::getLeaseOwner, null)
                    .set(AgentRunSuspension::getLeaseUntil, null)
                    .set(AgentRunSuspension::getUpdatedAt, now));
            runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                    .eq(AgentRun::getId, runId)
                    .eq(AgentRun::getActiveSuspensionId, existing.getId())
                    .set(AgentRun::getActiveSuspensionId, null)
                    .set(AgentRun::getUpdatedAt, now));
            cancelWaitingConditions(existing.getId(), WaitConstants.CANCELLED_STATUS, now);
        }
        Integer resolvedLoop = loopNo;
        if (resolvedLoop == null) {
            AgentRun run = runMapper.selectById(runId);
            resolvedLoop = run != null && run.getLoopCount() != null ? run.getLoopCount() : 0;
        }
        AgentRunSuspension entity = new AgentRunSuspension();
        entity.setSessionId(sessionId);
        entity.setRunId(runId);
        entity.setGeneration(0L);
        entity.setLoopNo(resolvedLoop);
        entity.setKind(kind);
        entity.setResumeAction(resumeAction);
        entity.setJoinPolicy(requestedPolicy);
        entity.setState(RunSuspensionConstants.STATE_PREPARING);
        entity.setAttempts(0);
        entity.setVersion(0L);
        try {
            suspensionMapper.insert(entity);
            return entity.getId();
        } catch (DuplicateKeyException e) {
            AgentRunSuspension raced = suspensionMapper.selectOne(new LambdaQueryWrapper<AgentRunSuspension>()
                    .eq(AgentRunSuspension::getRunId, runId)
                    .in(AgentRunSuspension::getState, List.of(
                            RunSuspensionConstants.STATE_PREPARING,
                            RunSuspensionConstants.STATE_PARKED,
                            RunSuspensionConstants.STATE_CLAIMED))
                    .orderByDesc(AgentRunSuspension::getId)
                    .last("LIMIT 1"));
            return raced == null ? null : raced.getId();
        }
    }

    @Override
    @Transactional
    public Long markParked(Long sessionId, Long runId, int loopNo, String projectedStatus) {
        AgentRunSuspension susp = suspensionMapper.selectOne(new LambdaQueryWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getRunId, runId)
                .in(AgentRunSuspension::getState, List.of(
                        RunSuspensionConstants.STATE_PREPARING,
                        RunSuspensionConstants.STATE_PARKED))
                .orderByDesc(AgentRunSuspension::getId)
                .last("LIMIT 1"));
        if (susp == null) {
            return null;
        }
        int updated = suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getId, susp.getId())
                .eq(AgentRunSuspension::getState, susp.getState())
                .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_PARKED)
                .set(AgentRunSuspension::getLoopNo, loopNo)
                .set(AgentRunSuspension::getVersion, (susp.getVersion() == null ? 0L : susp.getVersion()) + 1)
                .set(AgentRunSuspension::getUpdatedAt, LocalDateTime.now()));
        if (updated == 0) {
            return null;
        }
        LocalDateTime now = LocalDateTime.now();
        int runUpdated = runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                .eq(AgentRun::getId, runId)
                .notIn(AgentRun::getStatus, List.of("COMPLETED", "FAILED", "CANCELLED"))
                .set(AgentRun::getExecutionPhase, "PARKED")
                .set(AgentRun::getActiveSuspensionId, susp.getId())
                .set(AgentRun::getStatus, projectedStatus)
                .set(AgentRun::getExecutionOwner, null)
                .set(AgentRun::getExecutionLeaseUntil, null)
                .set(AgentRun::getUpdatedAt, now));
        if (runUpdated == 0) {
            // The run was cancelled/terminated before this park committed: close the batch instead of
            // leaving a PARKED suspension the dispatcher can never claim.
            suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                    .eq(AgentRunSuspension::getId, susp.getId())
                    .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_PARKED)
                    .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLOSED_CANCELLED)
                    .set(AgentRunSuspension::getCloseReason, "run not active at park")
                    .set(AgentRunSuspension::getUpdatedAt, now));
            cancelWaitingConditions(susp.getId(), WaitConstants.CANCELLED_STATUS, now);
            return null;
        }
        return susp.getId();
    }

    @Override
    @Transactional
    public RunSuspensionVO claimForDispatch(Long suspensionId, String owner, long leaseMillis) {
        if (suspensionId == null) return null;
        AgentRunSuspension susp = suspensionMapper.selectById(suspensionId);
        if (susp == null || !RunSuspensionConstants.STATE_PARKED.equals(susp.getState())) {
            return null;
        }
        Long triggerWaitId;
        if (RunSuspensionConstants.JOIN_ALL.equals(normalizeJoinPolicy(susp.getJoinPolicy()))) {
            List<AgentPendingWait> conditions = waitMapper.selectList(new LambdaQueryWrapper<AgentPendingWait>()
                    .eq(AgentPendingWait::getSuspensionId, suspensionId)
                    .orderByAsc(AgentPendingWait::getId));
            if (conditions.isEmpty()) {
                return null;
            }
            boolean stillWaiting = conditions.stream().anyMatch(c ->
                    WaitConstants.WAITING_STATUS.equals(c.getStatus()));
            if (stillWaiting) {
                return null;
            }
            AgentPendingWait trigger = conditions.stream()
                    .filter(c -> WaitConstants.READY_STATUS.equals(c.getStatus()))
                    .filter(c -> WaitConstants.KIND_CLARIFICATION.equals(c.getKind())
                            || WaitConstants.KIND_TOOL_APPROVAL.equals(c.getKind()))
                    .findFirst()
                    .orElseGet(() -> conditions.stream()
                            .filter(c -> WaitConstants.READY_STATUS.equals(c.getStatus()))
                            .findFirst().orElse(null));
            if (trigger == null) {
                return null;
            }
            triggerWaitId = trigger.getId();
        } else {
            List<AgentPendingWait> ready = waitMapper.selectList(new LambdaQueryWrapper<AgentPendingWait>()
                    .eq(AgentPendingWait::getSuspensionId, suspensionId)
                    .eq(AgentPendingWait::getStatus, WaitConstants.READY_STATUS)
                    .orderByAsc(AgentPendingWait::getId)
                    .last("LIMIT 1"));
            if (ready.isEmpty()) {
                return null;
            }
            triggerWaitId = ready.get(0).getId();
        }
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime leaseUntil = now.plusNanos(leaseMillis * 1_000_000L);
        int attempts = (susp.getAttempts() == null ? 0 : susp.getAttempts()) + 1;
        int updated = suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getId, suspensionId)
                .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_PARKED)
                .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLAIMED)
                .set(AgentRunSuspension::getTriggerWaitId, triggerWaitId)
                .set(AgentRunSuspension::getLeaseOwner, owner)
                .set(AgentRunSuspension::getLeaseUntil, leaseUntil)
                .set(AgentRunSuspension::getAttempts, attempts)
                .set(AgentRunSuspension::getLastError, null)
                .set(AgentRunSuspension::getVersion, (susp.getVersion() == null ? 0L : susp.getVersion()) + 1)
                .set(AgentRunSuspension::getUpdatedAt, now));
        if (updated == 0) {
            return null;
        }
        int runUpdated = runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                .eq(AgentRun::getId, susp.getRunId())
                .eq(AgentRun::getExecutionPhase, "PARKED")
                .notIn(AgentRun::getStatus, List.of("COMPLETED", "FAILED", "CANCELLED"))
                .set(AgentRun::getExecutionPhase, "RESUMING")
                .set(AgentRun::getStatus, RunStatus.RUNNING.name())
                .set(AgentRun::getActiveSuspensionId, suspensionId)
                .set(AgentRun::getExecutionOwner, owner)
                .set(AgentRun::getExecutionLeaseUntil, leaseUntil)
                .setSql("execution_fence = COALESCE(execution_fence, 0) + 1")
                .set(AgentRun::getUpdatedAt, now));
        if (runUpdated == 0) {
            // Stale batch (run terminal/cancelled or no longer PARKED): close it so the reconciler
            // does not keep redelivering the same unclaimable suspension forever.
            suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                    .eq(AgentRunSuspension::getId, suspensionId)
                    .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLAIMED)
                    .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLOSED_CANCELLED)
                    .set(AgentRunSuspension::getCloseReason, "run not parked")
                    .set(AgentRunSuspension::getLeaseOwner, null)
                    .set(AgentRunSuspension::getLeaseUntil, null)
                    .set(AgentRunSuspension::getUpdatedAt, now));
            cancelWaitingConditions(suspensionId, WaitConstants.CANCELLED_STATUS, now);
            return null;
        }
        AgentRun run = runMapper.selectById(susp.getRunId());
        if (run != null) {
            suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                    .eq(AgentRunSuspension::getId, suspensionId)
                    .set(AgentRunSuspension::getGeneration,
                            run.getExecutionFence() == null ? 1L : run.getExecutionFence()));
            susp.setGeneration(run.getExecutionFence());
        }
        susp.setState(RunSuspensionConstants.STATE_CLAIMED);
        susp.setTriggerWaitId(triggerWaitId);
        susp.setLeaseOwner(owner);
        susp.setLeaseUntil(leaseUntil);
        susp.setAttempts(attempts);
        RunSuspensionVO vo = toVO(susp);
        vo.setExecutionFence(run != null ? run.getExecutionFence() : null);
        return vo;
    }

    @Override
    @Transactional
    public boolean markApplied(Long suspensionId, Long fence) {
        if (suspensionId == null) return false;
        AgentRunSuspension susp = suspensionMapper.selectById(suspensionId);
        if (susp == null || !RunSuspensionConstants.STATE_CLAIMED.equals(susp.getState())) {
            return false;
        }
        LocalDateTime now = LocalDateTime.now();
        int runUpdated = runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                .eq(AgentRun::getId, susp.getRunId())
                .eq(AgentRun::getExecutionPhase, "RESUMING")
                .eq(AgentRun::getActiveSuspensionId, suspensionId)
                .eq(AgentRun::getExecutionFence, fence)
                .set(AgentRun::getExecutionPhase, "ACTIVE")
                .set(AgentRun::getActiveSuspensionId, null)
                .set(AgentRun::getStatus, RunStatus.RUNNING.name())
                .set(AgentRun::getExecutionOwner, null)
                .set(AgentRun::getExecutionLeaseUntil, null)
                .set(AgentRun::getUpdatedAt, now));
        if (runUpdated == 0) {
            return false;
        }
        int suspUpdated = suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getId, suspensionId)
                .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLAIMED)
                .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLOSED_RESUMED)
                .set(AgentRunSuspension::getCloseReason, "resumed")
                .set(AgentRunSuspension::getLeaseOwner, null)
                .set(AgentRunSuspension::getLeaseUntil, null)
                .set(AgentRunSuspension::getUpdatedAt, now));
        if (suspUpdated == 0) {
            throw new IllegalStateException("Suspension claim lost: " + suspensionId);
        }
        Long triggerId = susp.getTriggerWaitId();
        if (triggerId != null) {
            waitMapper.update(null, new LambdaUpdateWrapper<AgentPendingWait>()
                    .eq(AgentPendingWait::getId, triggerId)
                    .eq(AgentPendingWait::getStatus, WaitConstants.READY_STATUS)
                    .set(AgentPendingWait::getStatus, WaitConstants.CONSUMED_STATUS)
                    .set(AgentPendingWait::getResumedAt, now)
                    .set(AgentPendingWait::getUpdatedAt, now));
        }
        boolean joinAll = RunSuspensionConstants.JOIN_ALL.equals(normalizeJoinPolicy(susp.getJoinPolicy()));
        if (joinAll) {
            // ALL: every READY sibling result is injected into the resumed run, so mark it CONSUMED;
            // any leftover WAITING row is defensive and closed as SUPERSEDED.
            LambdaUpdateWrapper<AgentPendingWait> readySiblings = new LambdaUpdateWrapper<AgentPendingWait>()
                    .eq(AgentPendingWait::getSuspensionId, suspensionId)
                    .eq(AgentPendingWait::getStatus, WaitConstants.READY_STATUS)
                    .set(AgentPendingWait::getStatus, WaitConstants.CONSUMED_STATUS)
                    .set(AgentPendingWait::getResumedAt, now)
                    .set(AgentPendingWait::getUpdatedAt, now);
            if (triggerId != null) {
                readySiblings.ne(AgentPendingWait::getId, triggerId);
            }
            waitMapper.update(null, readySiblings);
            LambdaUpdateWrapper<AgentPendingWait> waitingSiblings = new LambdaUpdateWrapper<AgentPendingWait>()
                    .eq(AgentPendingWait::getSuspensionId, suspensionId)
                    .eq(AgentPendingWait::getStatus, WaitConstants.WAITING_STATUS)
                    .set(AgentPendingWait::getStatus, WaitConstants.SUPERSEDED_STATUS)
                    .set(AgentPendingWait::getUpdatedAt, now);
            if (triggerId != null) {
                waitingSiblings.ne(AgentPendingWait::getId, triggerId);
            }
            waitMapper.update(null, waitingSiblings);
        } else {
            LambdaUpdateWrapper<AgentPendingWait> others = new LambdaUpdateWrapper<AgentPendingWait>()
                    .eq(AgentPendingWait::getSuspensionId, suspensionId)
                    .in(AgentPendingWait::getStatus, List.of(
                            WaitConstants.WAITING_STATUS, WaitConstants.READY_STATUS))
                    .set(AgentPendingWait::getStatus, WaitConstants.SUPERSEDED_STATUS)
                    .set(AgentPendingWait::getUpdatedAt, now);
            if (triggerId != null) {
                others.ne(AgentPendingWait::getId, triggerId);
            }
            waitMapper.update(null, others);
        }
        return true;
    }

    private static String normalizeJoinPolicy(String policy) {
        return RunSuspensionConstants.JOIN_ALL.equalsIgnoreCase(policy)
                ? RunSuspensionConstants.JOIN_ALL
                : RunSuspensionConstants.JOIN_ANY;
    }

    @Override
    @Transactional
    public boolean renewClaim(Long suspensionId, long leaseMillis) {
        if (suspensionId == null || leaseMillis <= 0) {
            return false;
        }
        AgentRunSuspension susp = suspensionMapper.selectById(suspensionId);
        if (susp == null || !RunSuspensionConstants.STATE_CLAIMED.equals(susp.getState())) {
            return false;
        }
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime leaseUntil = now.plusNanos(leaseMillis * 1_000_000L);
        int updated = suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getId, suspensionId)
                .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLAIMED)
                .set(AgentRunSuspension::getLeaseUntil, leaseUntil)
                .set(AgentRunSuspension::getUpdatedAt, now));
        if (updated == 0) {
            return false;
        }
        runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                .eq(AgentRun::getId, susp.getRunId())
                .eq(AgentRun::getExecutionPhase, "RESUMING")
                .eq(AgentRun::getActiveSuspensionId, suspensionId)
                .set(AgentRun::getExecutionLeaseUntil, leaseUntil)
                .set(AgentRun::getUpdatedAt, now));
        return true;
    }

    @Override
    @Transactional
    public boolean releaseClaim(Long suspensionId, String error) {
        if (suspensionId == null) return false;
        AgentRunSuspension susp = suspensionMapper.selectById(suspensionId);
        if (susp == null || !RunSuspensionConstants.STATE_CLAIMED.equals(susp.getState())) {
            return false;
        }
        LocalDateTime now = LocalDateTime.now();
        String reason = error == null ? "resume failed" : (error.length() > 500 ? error.substring(0, 500) : error);
        int attempts = susp.getAttempts() == null ? 0 : susp.getAttempts();
        if (attempts >= RunSuspensionConstants.MAX_DISPATCH_ATTEMPTS) {
            suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                    .eq(AgentRunSuspension::getId, suspensionId)
                    .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLAIMED)
                    .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLOSED_FAILED)
                    .set(AgentRunSuspension::getCloseReason, "resume failed after retries")
                    .set(AgentRunSuspension::getLastError, reason)
                    .set(AgentRunSuspension::getLeaseOwner, null)
                    .set(AgentRunSuspension::getLeaseUntil, null)
                    .set(AgentRunSuspension::getUpdatedAt, now));
            runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                    .eq(AgentRun::getId, susp.getRunId())
                    .eq(AgentRun::getExecutionPhase, "RESUMING")
                    .set(AgentRun::getExecutionPhase, "TERMINAL")
                    .set(AgentRun::getActiveSuspensionId, null)
                    .set(AgentRun::getStatus, RunStatus.FAILED.name())
                    .set(AgentRun::getErrorMessage, reason)
                    .set(AgentRun::getExecutionOwner, null)
                    .set(AgentRun::getExecutionLeaseUntil, null)
                    .set(AgentRun::getUpdatedAt, now));
            cancelWaitingConditions(suspensionId, WaitConstants.CANCELLED_STATUS, now);
            return true;
        }
        int suspUpdated = suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getId, suspensionId)
                .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLAIMED)
                .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_PARKED)
                .set(AgentRunSuspension::getLastError, reason)
                .set(AgentRunSuspension::getLeaseOwner, null)
                .set(AgentRunSuspension::getLeaseUntil, null)
                .set(AgentRunSuspension::getUpdatedAt, now));
        if (suspUpdated == 0) {
            return false;
        }
        runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                .eq(AgentRun::getId, susp.getRunId())
                .eq(AgentRun::getExecutionPhase, "RESUMING")
                .set(AgentRun::getExecutionPhase, "PARKED")
                .set(AgentRun::getActiveSuspensionId, suspensionId)
                .set(AgentRun::getStatus, parkedStatusForKind(susp.getKind()))
                .set(AgentRun::getExecutionOwner, null)
                .set(AgentRun::getExecutionLeaseUntil, null)
                .setSql("execution_fence = COALESCE(execution_fence, 0) + 1")
                .set(AgentRun::getUpdatedAt, now));
        return true;
    }

    private static String parkedStatusForKind(String kind) {
        if (RunSuspensionConstants.KIND_CLARIFICATION.equals(kind)
                || RunSuspensionConstants.KIND_TOOL_APPROVAL.equals(kind)) {
            return RunStatus.AWAITING_USER.name();
        }
        return RunStatus.WAITING.name();
    }

    @Override
    @Transactional
    public boolean cancelOpenForRun(Long runId, String reason) {
        if (runId == null) return false;
        AgentRunSuspension susp = suspensionMapper.selectOne(new LambdaQueryWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getRunId, runId)
                .in(AgentRunSuspension::getState, List.of(
                        RunSuspensionConstants.STATE_PREPARING,
                        RunSuspensionConstants.STATE_PARKED,
                        RunSuspensionConstants.STATE_CLAIMED))
                .orderByDesc(AgentRunSuspension::getId)
                .last("LIMIT 1"));
        if (susp == null) return false;
        LocalDateTime now = LocalDateTime.now();
        String closeReason = reason == null ? "cancelled" : (reason.length() > 255 ? reason.substring(0, 255) : reason);
        suspensionMapper.update(null, new LambdaUpdateWrapper<AgentRunSuspension>()
                .eq(AgentRunSuspension::getId, susp.getId())
                .in(AgentRunSuspension::getState, List.of(
                        RunSuspensionConstants.STATE_PREPARING,
                        RunSuspensionConstants.STATE_PARKED,
                        RunSuspensionConstants.STATE_CLAIMED))
                .set(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLOSED_CANCELLED)
                .set(AgentRunSuspension::getCloseReason, closeReason)
                .set(AgentRunSuspension::getLeaseOwner, null)
                .set(AgentRunSuspension::getLeaseUntil, null)
                .set(AgentRunSuspension::getUpdatedAt, now));
        runMapper.update(null, new LambdaUpdateWrapper<AgentRun>()
                .eq(AgentRun::getId, runId)
                .eq(AgentRun::getActiveSuspensionId, susp.getId())
                .set(AgentRun::getActiveSuspensionId, null)
                .set(AgentRun::getUpdatedAt, now));
        cancelWaitingConditions(susp.getId(), WaitConstants.CANCELLED_STATUS, now);
        return true;
    }

    private void cancelWaitingConditions(Long suspensionId, String status, LocalDateTime now) {
        waitMapper.update(null, new LambdaUpdateWrapper<AgentPendingWait>()
                .eq(AgentPendingWait::getSuspensionId, suspensionId)
                .in(AgentPendingWait::getStatus, List.of(
                        WaitConstants.WAITING_STATUS, WaitConstants.READY_STATUS))
                .set(AgentPendingWait::getStatus, status)
                .set(AgentPendingWait::getUpdatedAt, now));
    }

    @Override
    public List<RunSuspensionVO> listDispatchable(int limit) {
        return suspensionMapper.selectList(new LambdaQueryWrapper<AgentRunSuspension>()
                        .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_PARKED)
                        .orderByAsc(AgentRunSuspension::getUpdatedAt)
                        .last("LIMIT " + Math.max(1, limit)))
                .stream().map(RunSuspensionServiceImpl::toVO).toList();
    }

    @Override
    public List<RunSuspensionVO> listExpiredClaims(LocalDateTime now, int limit) {
        if (now == null) return List.of();
        return suspensionMapper.selectList(new LambdaQueryWrapper<AgentRunSuspension>()
                        .eq(AgentRunSuspension::getState, RunSuspensionConstants.STATE_CLAIMED)
                        .lt(AgentRunSuspension::getLeaseUntil, now)
                        .orderByAsc(AgentRunSuspension::getLeaseUntil)
                        .last("LIMIT " + Math.max(1, limit)))
                .stream().map(RunSuspensionServiceImpl::toVO).toList();
    }
}
