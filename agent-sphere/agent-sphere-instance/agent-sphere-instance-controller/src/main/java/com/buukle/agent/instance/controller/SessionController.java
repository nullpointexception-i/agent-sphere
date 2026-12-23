package com.buukle.agent.instance.controller;


import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.SessionListScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.dto.CreateSessionDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateContextSummaryDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateSessionDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateSessionDeviceDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateSessionRunModeDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateSessionInputModeDTO;
import com.buukle.agent.instance.dtvo.dto.UpdateSummaryDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceUsageKind;
import com.buukle.agent.instance.dtvo.vo.SessionContextSummaryVO;
import com.buukle.agent.instance.dtvo.vo.SessionVO;
import com.buukle.agent.instance.service.InstanceService;
import com.buukle.agent.instance.service.SessionService;
import com.buukle.agent.instance.service.support.SessionAccessGuard;
import com.buukle.agent.instance.spi.RunSpi;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping(ApiPrefix.V1 + "/instance/sessions")
@RequiredArgsConstructor
@WithTenant
public class SessionController extends BaseController {
    private final SessionService sessionService;
    private final InstanceService instanceService;
    private final RunSpi runSpi;
    private final SessionAccessGuard sessionAccessGuard;

    @PostMapping
    public ResponseEntity<?> create(@Valid @RequestBody CreateSessionDTO dto) {
        var instance = instanceService.getInstance(dto.getAgentInstanceId());
        if (instance != null && InstanceUsageKind.SCENE.value()
                .equals(InstanceUsageKind.normalize(instance.getUsageKind()))) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "Scene sessions must be created from their application scene");
        }
        // Scene ownership is assigned only by application-scene creation paths.
        dto.setSceneId(null);
        SessionVO vo = sessionService.createSession(dto);
        return created(vo);
    }

    @GetMapping
    public ResponseEntity<?> list(@RequestParam(defaultValue = "0") int offset,
                                  @RequestParam(defaultValue = "20") int limit,
                                  @RequestParam(required = false) String keyword,
                                  @RequestParam(required = false) String scope,
                                  @RequestParam(required = false) String role,
                                  @RequestParam(required = false) Long threadId) {
        boolean adminScope = SessionListScope.TENANT.equalsIgnoreCase(scope)
                || SessionListScope.ORGANIZATION.equalsIgnoreCase(scope)
                || SessionListScope.ENTERPRISE.equalsIgnoreCase(scope);
        if (adminScope
                && !AuthContext.isSuperAdmin()
                && !AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT)) {
            throw new com.buukle.agent.common.exception.BizException(
                    com.buukle.agent.common.error.CommonErrorCode.FORBIDDEN,
                    "Conversation management scope requires administrator permission");
        }
        return ok(sessionService.listSessions(offset, limit, keyword, scope, role, threadId));
    }

    @GetMapping("/page")
    public ResponseEntity<?> pageByInstance(@RequestParam Long instanceId,
                                            @RequestParam(defaultValue = "1") int page,
                                            @RequestParam(defaultValue = "20") int size,
                                            @RequestParam(required = false) String keyword) {
        instanceService.getInstance(instanceId);
        return ok(sessionService.pageSessionsByInstance(instanceId, keyword, page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> get(@PathVariable Long id) {
        return ok(sessionAccessGuard.requireReadable(id));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @Valid @RequestBody UpdateSessionDTO dto) {
        sessionAccessGuard.requireWritable(id);
        return ok(sessionService.updateSession(id, dto.getTitle()));
    }

    @PutMapping("/{id}/active-input-mode")
    public ResponseEntity<?> updateActiveInputMode(@PathVariable Long id,
                                                   @RequestBody UpdateSessionInputModeDTO dto) {
        sessionAccessGuard.requireWritable(id);
        return ok(sessionService.updateActiveInputMode(id, dto.getActiveInputMode()));
    }

    @PutMapping("/{id}/run-mode")
    public ResponseEntity<?> updateRunMode(@PathVariable Long id,
                                           @Valid @RequestBody UpdateSessionRunModeDTO dto) {
        sessionAccessGuard.requireWritable(id);
        return ok(sessionService.updateRunMode(id, dto.getRunMode()));
    }

    @PutMapping("/{id}/device-connection")
    public ResponseEntity<?> updateDeviceConnection(@PathVariable Long id,
                                                 @RequestBody UpdateSessionDeviceDTO dto) {
        sessionAccessGuard.requireWritable(id);
        return ok(sessionService.updateDeviceConnection(id, dto.getDeviceConnectionId()));
    }

    @PutMapping("/{id}/summary")
    public ResponseEntity<?> updateSummary(@PathVariable Long id, @Valid @RequestBody UpdateSummaryDTO dto) {
        sessionAccessGuard.requireWritable(id);
        sessionService.updateSummaryManually(id, dto.getSummary());
        return ok();
    }

    /** Rolling summary used as the session's model context, not the manual agent_session note. */
    @GetMapping("/{id}/context-summary")
    public ResponseEntity<?> getContextSummary(@PathVariable Long id) {
        sessionAccessGuard.requireReadable(id);
        String summary = sessionService.getContextSummary(id);
        return ok(new SessionContextSummaryVO().setSummary(summary == null ? "" : summary));
    }

    @PutMapping("/{id}/context-summary")
    public ResponseEntity<?> updateContextSummary(@PathVariable Long id,
                                                  @Valid @RequestBody UpdateContextSummaryDTO dto) {
        sessionAccessGuard.requireWritable(id);
        if (!sessionService.updateContextSummary(id, dto.getSummary())) {
            throw new BizException(CommonErrorCode.CONFLICT,
                    "Context summary update conflict; refresh and retry");
        }
        return ok();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> close(@PathVariable Long id) {
        sessionAccessGuard.requireWritable(id);
        sessionService.closeSession(id);
        return deleted();
    }

    @DeleteMapping("/batch")
    public ResponseEntity<?> batchClose(@RequestBody List<Long> ids) {
        for (Long id : ids) {
            sessionAccessGuard.requireWritable(id);
        }
        sessionService.batchCloseSessions(ids);
        return deleted();
    }

    @GetMapping("/{id}/history/messages")
    public ResponseEntity<?> messageHistory(@PathVariable Long id,
                                            @RequestParam String direction,
                                            @RequestParam(required = false) Long runId) {
        sessionAccessGuard.requireReadable(id);
        return ok(runSpi.getMessageHistory(id, direction, runId));
    }
}
