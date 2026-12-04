package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.instance.dtvo.vo.RunVO;
import com.buukle.agent.instance.dtvo.vo.ToolApprovalVO;
import com.buukle.agent.instance.spi.RunSpi;
import com.buukle.agent.instance.spi.ToolApprovalSpi;
import com.buukle.agent.device.dtvo.dto.DesktopApprovalCreateDTO;
import com.buukle.agent.device.dtvo.dto.DesktopApprovalDecisionDTO;
import com.buukle.agent.device.service.DeviceConnectionAuthInterceptor;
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
import java.util.Set;
import java.util.UUID;

/** Device-token API for desktop-local approvals, stored in the unified approval table. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices/me/approvals")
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
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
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
                run.getId(), connectionId, dto.getToolCalls(), dto.getScope(),
                LocalDateTime.now().plusSeconds(seconds)));
    }

    @GetMapping("/{approvalId}")
    public ResponseEntity<?> get(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @PathVariable String approvalId) {
        ToolApprovalVO approval = requireOwned(connectionId, approvalId);
        return ok(approval);
    }

    @PostMapping("/{approvalId}/decision")
    public ResponseEntity<?> decide(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @PathVariable String approvalId,
            @RequestBody DesktopApprovalDecisionDTO dto) {
        requireOwned(connectionId, approvalId);
        String status = dto.getStatus() == null ? "" : dto.getStatus().trim().toUpperCase();
        if (!FINAL_STATUSES.contains(status)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "invalid approval status");
        }
        ToolApprovalVO resolved = toolApprovalSpi.resolveDesktop(approvalId, connectionId,
                dto.getDecisions(), status, AuthContext.getUsername());
        if (resolved == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "Approval is no longer pending; refresh and try again");
        }
        return ok(resolved);
    }

    private ToolApprovalVO requireOwned(Long connectionId, String approvalId) {
        ToolApprovalVO approval = toolApprovalSpi.getDesktopApproval(approvalId);
        if (approval == null || !connectionId.equals(approval.getConnectionId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "approval not found");
        }
        return approval;
    }
}
