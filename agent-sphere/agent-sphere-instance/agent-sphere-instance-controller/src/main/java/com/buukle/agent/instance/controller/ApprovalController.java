package com.buukle.agent.instance.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.approval.ToolApprovalSource;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.instance.dtvo.dto.DecideApprovalDTO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.service.support.SessionAccessGuard;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Set;

/** Unified approval query/decision for the web console (cloud and desktop). */
@RestController
@RequestMapping(ApiPrefix.V1 + "/instance/approvals")
@RequiredArgsConstructor
public class ApprovalController extends BaseController {

    private static final Set<String> FINAL_STATUSES =
            Set.of("APPROVED", "DENIED", "CANCELLED", "EXPIRED");

    private final ToolApprovalSpi toolApprovalSpi;
    private final SessionAccessGuard sessionAccessGuard;

    @GetMapping
    public ResponseEntity<?> list(@RequestParam(required = false) Long sessionId,
                                  @RequestParam(required = false) Long runId,
                                  @RequestParam(required = false) String status,
                                  @RequestParam(required = false) String source) {
        List<ToolApprovalVO> rows = toolApprovalSpi.listApprovals(sessionId, runId, status, source);
        return ok(rows);
    }

    @PostMapping("/{approvalId}/decision")
    public ResponseEntity<?> decide(@PathVariable String approvalId,
                                    @RequestBody DecideApprovalDTO dto) {
        ToolApprovalVO approval = toolApprovalSpi.getByApprovalId(approvalId);
        if (approval == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "approval not found");
        }
        sessionAccessGuard.requireWritable(approval.getSessionId());
        String status = dto.getStatus() == null ? "" : dto.getStatus().trim().toUpperCase();
        if (!FINAL_STATUSES.contains(status)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "invalid approval status");
        }
        if (!ToolApprovalSource.DESKTOP.name().equals(approval.getSource())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "cloud approvals must be resolved through the chat approval endpoint");
        }
        ToolApprovalVO resolved = toolApprovalSpi.resolveDesktop(approvalId, approval.getConnectionId(),
                dto.getDecisions(), status, AuthContext.getUsername());
        if (resolved == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Approval is no longer pending; refresh and try again");
        }
        return ok(resolved);
    }
}
