package com.buukle.agent.instance.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.notification.ApprovalChangedPort;
import com.buukle.agent.instance.domain.AgentToolApproval;
import com.buukle.agent.instance.dtvo.enums.ToolApprovalState;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.repository.AgentToolApprovalMapper;
import com.buukle.agent.instance.spi.ApprovalNotificationPort;
import com.buukle.agent.instance.spi.SessionSpi;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventDataVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.ToolApprovalEvent;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.core.type.TypeReference;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class ToolApprovalServiceImpl implements ToolApprovalSpi {

    private static final String SOURCE_CLOUD = "CLOUD";
    private static final String SOURCE_DESKTOP = "DESKTOP";
    private static final String EXECUTOR_BACKEND = "BACKEND";
    private static final String EXECUTOR_DESKTOP = "DESKTOP";

    private final AgentToolApprovalMapper mapper;
    private final ObjectProvider<ApprovalNotificationPort> approvalNotificationPort;
    private final ObjectProvider<ApprovalChangedPort> approvalChangedPort;
    private final UserSpi userSpi;
    private final SessionSpi sessionSpi;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    public void createPending(String approvalId, Long sessionId, Long runId, String toolCallsJson) {
        AgentToolApproval row = new AgentToolApproval();
        row.setApprovalId(approvalId);
        row.setSessionId(sessionId);
        row.setRunId(runId);
        row.setToolCallsJson(toolCallsJson);
        row.setStatus(ToolApprovalState.PENDING);
        row.setSource(SOURCE_CLOUD);
        row.setExecutor(EXECUTOR_BACKEND);
        mapper.insert(row);
        publishActorChanged(toVO(row));
    }

    @Override
    public ToolApprovalVO getPending(Long sessionId) {
        AgentToolApproval row = mapper.selectOne(new LambdaQueryWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getSessionId, sessionId)
                .eq(AgentToolApproval::getStatus, ToolApprovalState.PENDING)
                .eq(AgentToolApproval::getSource, SOURCE_CLOUD)
                .orderByAsc(AgentToolApproval::getId)
                .last("LIMIT 1"));
        return toVO(row);
    }

    @Override
    public ToolApprovalVO getByApprovalId(String approvalId) {
        return toVO(mapper.selectOne(new LambdaQueryWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getApprovalId, approvalId)
                .last("LIMIT 1")));
    }

    @Override
    public List<ToolApprovalVO> listPendingByRunId(Long runId) {
        return mapper.selectList(new LambdaQueryWrapper<AgentToolApproval>()
                        .eq(AgentToolApproval::getRunId, runId)
                        .eq(AgentToolApproval::getStatus, ToolApprovalState.PENDING)
                        .eq(AgentToolApproval::getSource, SOURCE_CLOUD)
                        .orderByAsc(AgentToolApproval::getId))
                .stream().map(ToolApprovalServiceImpl::toVO).toList();
    }

    @Override
    public ToolApprovalVO findResumableByRunId(Long runId) {
        AgentToolApproval row = mapper.selectOne(new LambdaQueryWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getRunId, runId)
                .eq(AgentToolApproval::getStatus, ToolApprovalState.APPROVED)
                .eq(AgentToolApproval::getSource, SOURCE_CLOUD)
                .orderByDesc(AgentToolApproval::getId)
                .last("LIMIT 1"));
        return toVO(row);
    }

    @Override
    public void resolve(String approvalId, List<ApprovalDecisionDTO> decisions, String status,
                        String approvedBy) {
        mapper.update(null, new LambdaUpdateWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getApprovalId, approvalId)
                .set(AgentToolApproval::getDecisionsJson, JsonUtils.toJson(decisions))
                .set(AgentToolApproval::getStatus, status)
                .set(AgentToolApproval::getApprovedBy, approvedBy)
                .set(AgentToolApproval::getDecidedAt, java.time.LocalDateTime.now()));
        publishDecisionChanged(getByApprovalId(approvalId));
    }

    @Override
    public ToolApprovalVO createDesktopPending(String approvalId, Long sessionId, Long runId,
                                               Long deviceId, String toolCallsJson,
                                               String scope, java.time.LocalDateTime expiresAt) {
        AgentToolApproval row = new AgentToolApproval();
        row.setApprovalId(approvalId);
        row.setSessionId(sessionId);
        row.setRunId(runId);
        row.setToolCallsJson(toolCallsJson);
        row.setStatus(ToolApprovalState.PENDING);
        row.setSource(SOURCE_DESKTOP);
        row.setExecutor(EXECUTOR_DESKTOP);
        row.setDeviceId(deviceId);
        row.setScope(scope);
        row.setExpiresAt(expiresAt);
        mapper.insert(row);
        ToolApprovalVO created = toVO(row);
        publishRuntime(ToolApprovalEvent.TOOL_APPROVAL_PENDING, created);
        publishActorChanged(created);
        return created;
    }

    @Override
    public ToolApprovalVO resolveDesktop(String approvalId, Long deviceId,
                                         List<ApprovalDecisionDTO> decisions,
                                         String status, String approvedBy) {
        mapper.update(null, new LambdaUpdateWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getApprovalId, approvalId)
                .eq(AgentToolApproval::getDeviceId, deviceId)
                .eq(AgentToolApproval::getStatus, ToolApprovalState.PENDING)
                .set(AgentToolApproval::getDecisionsJson, JsonUtils.toJson(decisions))
                .set(AgentToolApproval::getStatus, status)
                .set(AgentToolApproval::getApprovedBy, approvedBy)
                .set(AgentToolApproval::getDecidedAt, java.time.LocalDateTime.now()));
        ToolApprovalVO updated = getByApprovalId(approvalId);
        notifyDesktop(approvalId, deviceId, status, updated);
        publishRuntime(ToolApprovalState.APPROVED.equals(status) || ToolApprovalState.DENIED.equals(status)
                ? ToolApprovalEvent.TOOL_APPROVAL_RESPONDED
                : ToolApprovalEvent.TOOL_APPROVAL_DISMISSED, updated);
        publishDecisionChanged(updated);
        return updated;
    }

    /** Notify the acting user (and the approval owner when different) that the list changed. */
    private void publishActorChanged(ToolApprovalVO approval) {
        publishChanged(currentUserId(), approval);
    }

    private void publishDecisionChanged(ToolApprovalVO approval) {
        Long actor = currentUserId();
        publishChanged(actor, approval);
        Long owner = resolveOwner(approval);
        if (owner != null && !owner.equals(actor)) {
            publishChanged(owner, approval);
        }
    }

    private Long currentUserId() {
        Long userId = AuthContext.getUserId();
        if (userId != null) {
            return userId;
        }
        String username = AuthContext.getUsername();
        if (username == null || username.isBlank()) {
            return null;
        }
        try {
            return userSpi.findUserIdByUsername(username);
        } catch (Exception e) {
            log.debug("Approval actor lookup failed: user={}, error={}", username, e.getMessage());
            return null;
        }
    }

    private Long resolveOwner(ToolApprovalVO approval) {
        if (approval == null || approval.getCreatedBy() == null) {
            return null;
        }
        try {
            return userSpi.findUserIdByUsername(approval.getCreatedBy());
        } catch (Exception e) {
            log.debug("Approval owner lookup failed: approval={}, error={}",
                    approval.getApprovalId(), e.getMessage());
            return null;
        }
    }

    private void publishChanged(Long userId, ToolApprovalVO approval) {
        if (userId == null || approval == null) {
            return;
        }
        SessionVO session = sessionInfo(approval.getSessionId());
        String sessionType = session == null ? null : session.getSessionType();
        Long threadId = session == null ? null : session.getThreadId();
        afterCommit(() -> {
            ApprovalChangedPort port = approvalChangedPort.getIfAvailable();
            if (port == null) {
                return;
            }
            try {
                port.publishApprovalChanged(userId, approval.getApprovalId(),
                        approval.getStatus(), approval.getSource(),
                        approval.getSessionId(), sessionType, threadId);
            } catch (Exception e) {
                log.warn("Approval change publish failed: approval={}, user={}, error={}",
                        approval.getApprovalId(), userId, e.getMessage());
            }
        });
    }

    /** Publish the same runtime event cloud approvals use, so timeline/SSE/router cards all update. */
    private void publishRuntime(ToolApprovalEvent type, ToolApprovalVO approval) {
        if (approval == null || approval.getSessionId() == null) {
            return;
        }
        SessionVO session = sessionInfo(approval.getSessionId());
        RuntimeEventDataVO data = RuntimeEventDataVO.builder()
                .sessionId(approval.getSessionId())
                .runId(approval.getRunId())
                .approvalId(approval.getApprovalId())
                .toolCallsJson(approval.getToolCallsJson())
                .approvalSource(approval.getSource())
                .sessionType(session == null ? null : session.getSessionType())
                .threadId(session == null ? null : session.getThreadId())
                .prompt("Tool call requires confirmation")
                .build();
        afterCommit(() -> eventPublisher.publishEvent(new RuntimeEventVO(type, data)));
    }

    private SessionVO sessionInfo(Long sessionId) {
        if (sessionId == null) {
            return null;
        }
        try {
            return sessionSpi.getSession(sessionId);
        } catch (Exception e) {
            log.debug("Approval session lookup failed: session={}, error={}",
                    sessionId, e.getMessage());
            return null;
        }
    }

    private static void afterCommit(Runnable action) {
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

    /** Push the decision to the owning device so its SSE client resolves without polling. */
    private void notifyDesktop(String approvalId, Long deviceId, String status,
                               ToolApprovalVO updated) {
        if (deviceId == null || updated == null
                || !status.equals(updated.getStatus())) {
            return;
        }
        ApprovalNotificationPort port = approvalNotificationPort.getIfAvailable();
        if (port == null) {
            return;
        }
        try {
            port.notifyDecided(approvalId, deviceId, status);
        } catch (Exception e) {
            log.warn("Desktop approval notification failed: approval={}, device={}, error={}",
                    approvalId, deviceId, e.getMessage());
        }
    }

    @Override
    public ToolApprovalVO getDesktopApproval(String approvalId) {
        return getByApprovalId(approvalId);
    }

    @Override
    public List<ToolApprovalVO> listApprovals(Long sessionId, Long runId, String status,
                                              String source) {
        return mapper.selectList(new LambdaQueryWrapper<AgentToolApproval>()
                        .eq(sessionId != null, AgentToolApproval::getSessionId, sessionId)
                        .eq(runId != null, AgentToolApproval::getRunId, runId)
                        .eq(status != null && !status.isBlank(), AgentToolApproval::getStatus, status)
                        .eq(source != null && !source.isBlank(), AgentToolApproval::getSource, source)
                        .orderByDesc(AgentToolApproval::getId)
                        .last("LIMIT 100"))
                .stream().map(ToolApprovalServiceImpl::toVO).toList();
    }

    @Override
    public void consume(String approvalId) {
        mapper.update(null, new LambdaUpdateWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getApprovalId, approvalId)
                .eq(AgentToolApproval::getStatus, ToolApprovalState.APPROVED)
                .set(AgentToolApproval::getStatus, ToolApprovalState.CONSUMED));
    }

    @Override
    public void dismissByRunId(Long runId, String status) {
        mapper.update(null, new LambdaUpdateWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getRunId, runId)
                .eq(AgentToolApproval::getStatus, ToolApprovalState.PENDING)
                .eq(AgentToolApproval::getSource, SOURCE_CLOUD)
                .set(AgentToolApproval::getStatus, status));

        // Desktop approvals bypass the kernel dismissal path; close their card/SSE projections too.
        List<AgentToolApproval> desktopPending = mapper.selectList(
                new LambdaQueryWrapper<AgentToolApproval>()
                        .eq(AgentToolApproval::getRunId, runId)
                        .eq(AgentToolApproval::getStatus, ToolApprovalState.PENDING)
                        .eq(AgentToolApproval::getSource, SOURCE_DESKTOP));
        if (desktopPending.isEmpty()) {
            return;
        }
        mapper.update(null, new LambdaUpdateWrapper<AgentToolApproval>()
                .eq(AgentToolApproval::getRunId, runId)
                .eq(AgentToolApproval::getStatus, ToolApprovalState.PENDING)
                .eq(AgentToolApproval::getSource, SOURCE_DESKTOP)
                .set(AgentToolApproval::getStatus, status));
        for (AgentToolApproval row : desktopPending) {
            row.setStatus(status);
            ToolApprovalVO vo = toVO(row);
            publishRuntime(ToolApprovalEvent.TOOL_APPROVAL_DISMISSED, vo);
            publishChanged(resolveOwner(vo), vo);
        }
    }

    private static ToolApprovalVO toVO(AgentToolApproval row) {
        if (row == null) return null;
        ToolApprovalVO vo = new ToolApprovalVO();
        vo.setId(row.getId());
        vo.setApprovalId(row.getApprovalId());
        vo.setSessionId(row.getSessionId());
        vo.setRunId(row.getRunId());
        vo.setToolCallsJson(row.getToolCallsJson());
        if (row.getDecisionsJson() != null) {
            try {
                vo.setDecisions(JsonUtils.parse(row.getDecisionsJson(),
                        new TypeReference<List<ApprovalDecisionDTO>>() {
                        }));
            } catch (Exception e) {
                log.warn("Approval decisions parse failed: approval={}, error={}",
                        row.getApprovalId(), e.getMessage());
            }
        }
        vo.setStatus(row.getStatus());
        vo.setSource(row.getSource());
        vo.setExecutor(row.getExecutor());
        vo.setDeviceId(row.getDeviceId());
        vo.setScope(row.getScope());
        vo.setExpiresAt(row.getExpiresAt());
        vo.setApprovedBy(row.getApprovedBy());
        vo.setDecidedAt(row.getDecidedAt());
        vo.setCreatedBy(row.getCreatedBy());
        return vo;
    }
}
