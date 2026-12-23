package com.buukle.agent.tasks.controller;

import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.tasks.dtvo.automation.PreviewTaskAutomationDTO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationPreviewVO;
import com.buukle.agent.tasks.dtvo.automation.UpdateTaskAutomationDTO;
import com.buukle.agent.tasks.service.TaskAutomationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** User-facing management for periodic session automations (tools create; this API edits). */
@WithTenant
@RestController
@RequestMapping(ApiPrefix.V1 + "/task-automations")
@RequiredArgsConstructor
public class TaskAutomationController extends BaseController {

    private final TaskAutomationService automationService;

    @GetMapping
    public ResponseEntity<?> list(@RequestParam(required = false) Long sessionId,
                                  @RequestParam(required = false) String status) {
        return ok(automationService.list(sessionId, status));
    }

    @GetMapping("/page")
    public ResponseEntity<?> page(@RequestParam(required = false) Long sessionId,
                                  @RequestParam(required = false) String status,
                                  @RequestParam(required = false) Long instanceId,
                                  @RequestParam(required = false) String keyword,
                                  @RequestParam(defaultValue = "1") int page,
                                  @RequestParam(defaultValue = "20") int size) {
        return ok(automationService.page(sessionId, status, instanceId, keyword, page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> get(@PathVariable Long id) {
        return ok(automationService.get(id));
    }

    @GetMapping("/{id}/logs")
    public ResponseEntity<?> logs(@PathVariable Long id,
                                  @RequestParam(required = false, defaultValue = "50") int limit) {
        return ok(automationService.listLogs(id, limit));
    }

    @AuditLog(action = "UPDATE", resourceType = "TaskAutomation", resourceId = "#id")
    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id,
                                    @Valid @RequestBody UpdateTaskAutomationDTO dto) {
        return ok(automationService.update(null, id, dto));
    }

    @AuditLog(action = "PAUSE", resourceType = "TaskAutomation", resourceId = "#id")
    @PostMapping("/{id}/pause")
    public ResponseEntity<?> pause(@PathVariable Long id) {
        return ok(automationService.pause(null, id));
    }

    @AuditLog(action = "RESUME", resourceType = "TaskAutomation", resourceId = "#id")
    @PostMapping("/{id}/resume")
    public ResponseEntity<?> resume(@PathVariable Long id) {
        return ok(automationService.resume(null, id));
    }

    @AuditLog(action = "CANCEL", resourceType = "TaskAutomation", resourceId = "#id")
    @PostMapping("/{id}/cancel")
    public ResponseEntity<?> cancel(@PathVariable Long id) {
        return ok(automationService.cancel(null, id));
    }

    @PostMapping("/preview")
    public ResponseEntity<?> preview(@Valid @RequestBody PreviewTaskAutomationDTO dto) {
        int count = dto.getCount() == null
                ? TaskAutomationConstants.DEFAULT_PREVIEW_COUNT : dto.getCount();
        return ok(new TaskAutomationPreviewVO(
                automationService.previewNextFires(dto.getCron(), dto.getTimezone(), count)));
    }
}
