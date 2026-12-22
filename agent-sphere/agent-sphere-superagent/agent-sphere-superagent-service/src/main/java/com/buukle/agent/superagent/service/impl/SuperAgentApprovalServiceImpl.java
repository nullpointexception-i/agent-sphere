package com.buukle.agent.superagent.service.impl;

import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ToolApprovalSource;
import com.buukle.agent.common.constant.ToolApprovalDecision;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.enums.ToolApprovalState;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.superagent.dtvo.dto.ResolveApprovalDTO;
import com.buukle.agent.superagent.dtvo.vo.PendingApprovalVO;
import com.buukle.agent.superagent.repository.PendingApprovalRow;
import com.buukle.agent.superagent.repository.SuperAgentApprovalMapper;
import com.buukle.agent.superagent.service.SuperAgentApprovalService;
import com.buukle.agent.superagent.spi.RouterInputResumePort;
import com.buukle.agent.util.json.JsonUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Slf4j
@Service
@RequiredArgsConstructor
public class SuperAgentApprovalServiceImpl implements SuperAgentApprovalService {

    private static final DateTimeFormatter DTF =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final String STATUS_PENDING = "PENDING";

    private final SuperAgentApprovalMapper approvalMapper;
    private final ObjectProvider<RouterInputResumePort> resumePortProvider;
    private final ToolApprovalSpi toolApprovalSpi;

    @Override
    public List<PendingApprovalVO> listPending(Long sessionId, Long superAgentId,
                                               Long workItemId) {
        Long userId = currentUserId();
        List<PendingApprovalRow> rows = AuthContext.isSuperAdmin()
                ? approvalMapper.listPendingAll()
                : approvalMapper.listPendingForOwner(userId, AuthContext.getUsername());
        List<PendingApprovalVO> result = new ArrayList<>(rows.size());
        for (PendingApprovalRow row : rows) {
            if (!matchesFilter(row, sessionId, superAgentId, workItemId)) {
                continue;
            }
            PendingApprovalVO vo = new PendingApprovalVO();
            vo.setApprovalId(row.getApprovalId());
            vo.setSessionId(row.getSessionId());
            vo.setRunId(row.getRunId());
            vo.setSessionType(row.getSessionType());
            vo.setSuperAgentId(row.getSuperAgentId());
            vo.setAgentName(row.getAgentName());
            vo.setWorkItemId(row.getWorkItemId());
            vo.setSessionTitle(row.getSessionTitle());
            vo.setCreatedAt(row.getCreatedAt() == null ? null
                    : row.getCreatedAt().format(DTF));
            result.add(vo);
        }
        return result;
    }

    private static boolean matchesFilter(PendingApprovalRow row, Long sessionId,
                                         Long superAgentId, Long workItemId) {
        return (sessionId == null || Objects.equals(sessionId, row.getSessionId()))
                && (superAgentId == null || Objects.equals(superAgentId, row.getSuperAgentId()))
                && (workItemId == null || Objects.equals(workItemId, row.getWorkItemId()));
    }

    @Override
    public void resolve(String approvalId, ResolveApprovalDTO dto) {
        if (approvalId == null || approvalId.isBlank()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "approvalId is required");
        }
        PendingApprovalRow row = approvalMapper.findByApprovalId(approvalId);
        if (row == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "approval not found");
        }
        if (!STATUS_PENDING.equals(row.getStatus())) {
            // Another tab/device already handled it: keep the inbox idempotent.
            return;
        }
        Long userId = currentUserId();
        if (!AuthContext.isSuperAdmin() && !Objects.equals(userId, row.getOwnerUserId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN);
        }
        String approver = AuthContext.getUsername();
        if (ToolApprovalSource.DESKTOP.name().equalsIgnoreCase(row.getSource())) {
            ToolApprovalVO resolved = toolApprovalSpi.resolveDesktop(
                    approvalId, row.getConnectionId(), dto.getDecisions(),
                    desktopStatus(dto), approver);
            if (resolved == null) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "Approval is no longer pending; refresh and try again");
            }
        } else {
            RouterInputResumePort port = resumePortProvider.getIfAvailable();
            if (port == null) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "runtime resume port is unavailable");
            }
            port.resolveApproval(row.getSessionId(), row.getRunId(), approvalId,
                    dto.getDecisions(), approver);
        }
        log.info("Super-agent approval resolved: approval={}, session={}, run={}, by={}",
                approvalId, row.getSessionId(), row.getRunId(), approver);
    }

    private static String desktopStatus(ResolveApprovalDTO dto) {
        List<ApprovalDecisionDTO> decisions = dto == null ? null : dto.getDecisions();
        boolean allDenied = decisions == null || decisions.isEmpty()
                || decisions.stream().allMatch(item ->
                        item == null || ToolApprovalDecision.DENY.name().equalsIgnoreCase(item.decision()));
        return allDenied ? ToolApprovalState.DENIED : ToolApprovalState.APPROVED;
    }

    private static Long currentUserId() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return userId;
    }
}
