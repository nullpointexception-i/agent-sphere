package com.buukle.agent.superagent.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.superagent.dtvo.dto.DesktopApprovalCreateDTO;
import com.buukle.agent.superagent.dtvo.dto.DesktopApprovalDecisionDTO;
import com.buukle.agent.superagent.service.LocalRuntimeAuthInterceptor;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.core.type.TypeReference;

/** Device-token API for desktop-local approvals, stored in the unified approval table. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/local-runtimes/me/approvals")
@RequiredArgsConstructor
public class DesktopApprovalController extends BaseController {

    private static final String APPROVAL_PREFIX = "dev-";
    private static final Set<String> FINAL_STATUSES =
            Set.of("APPROVED", "DENIED", "EXPIRED", "CANCELLED");
    private static final int DEFAULT_EXPIRES_SEC = 300;
    private static final int MAX_EXPIRES_SEC = 3600;

    private final ToolApprovalSpi toolApprovalSpi;
    private final RunSpi runSpi;

    @PostMapping
    public ResponseEntity<?> create(
            @RequestAttribute(LocalRuntimeAuthInterceptor.RUNTIME_ATTR) Long runtimeId,
            @Valid @RequestBody DesktopApprovalCreateDTO dto) {
        RunVO run = runSpi.getRun(dto.getRunId());
        if (run == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "run not found");
        }
        int seconds = dto.getExpiresInSec() == null
                ? DEFAULT_EXPIRES_SEC
                : Math.max(10, Math.min(MAX_EXPIRES_SEC, dto.getExpiresInSec()));
        String approvalId = APPROVAL_PREFIX + UUID.randomUUID();
        return created(toolApprovalSpi.createDesktopPending(approvalId, run.getSessionId(),
                run.getId(), runtimeId, dto.getToolCallsJson(), dto.getScope(),
                LocalDateTime.now().plusSeconds(seconds)));
    }

    @GetMapping("/{approvalId}")
    public ResponseEntity<?> get(
            @RequestAttribute(LocalRuntimeAuthInterceptor.RUNTIME_ATTR) Long runtimeId,
            @PathVariable String approvalId) {
        ToolApprovalVO approval = requireOwned(runtimeId, approvalId);
        return ok(approval);
    }

    @PostMapping("/{approvalId}/decision")
    public ResponseEntity<?> decide(
            @RequestAttribute(LocalRuntimeAuthInterceptor.RUNTIME_ATTR) Long runtimeId,
            @PathVariable String approvalId,
            @RequestBody DesktopApprovalDecisionDTO dto) {
        requireOwned(runtimeId, approvalId);
        String status = dto.getStatus() == null ? "" : dto.getStatus().trim().toUpperCase();
        if (!FINAL_STATUSES.contains(status)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "invalid approval status");
        }
        List<ApprovalDecisionDTO> decisions = dto.getDecisions();
        if ((decisions == null || decisions.isEmpty()) && dto.getDecisionsJson() != null) {
            try {
                decisions = JsonUtils.parse(dto.getDecisionsJson(),
                        new TypeReference<List<ApprovalDecisionDTO>>() {
                        });
            } catch (Exception e) {
                throw new BizException(CommonErrorCode.PARAM_INVALID, "invalid decisions");
            }
        }
        return ok(toolApprovalSpi.resolveDesktop(approvalId, runtimeId,
                decisions, status, AuthContext.getUsername()));
    }

    private ToolApprovalVO requireOwned(Long runtimeId, String approvalId) {
        ToolApprovalVO approval = toolApprovalSpi.getDesktopApproval(approvalId);
        if (approval == null || !runtimeId.equals(approval.getDeviceId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "approval not found");
        }
        return approval;
    }
}
