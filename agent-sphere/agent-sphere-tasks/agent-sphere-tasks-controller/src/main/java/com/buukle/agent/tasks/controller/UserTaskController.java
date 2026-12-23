package com.buukle.agent.tasks.controller;

import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.tasks.service.AgentTaskService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Current-user task center API: always scoped to the logged-in user within the
 * resolved tenant, independent of the external business open API.
 */
@WithTenant
@RestController
@RequestMapping(ApiPrefix.V1 + "/tasks")
@RequiredArgsConstructor
public class UserTaskController extends BaseController {

    private final AgentTaskService taskService;

    @GetMapping("/page")
    public ResponseEntity<?> page(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long instanceId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok(taskService.pageMine(keyword, status, instanceId, page, size,
                TenantContext.get(), AuthContext.getUsername()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> get(
            @PathVariable Long id,
            @RequestParam(required = false) Integer logOffset,
            @RequestParam(required = false) Integer toolLogOffset) {
        return ok(taskService.getMine(id, logOffset, toolLogOffset,
                AuthContext.getUsername(), TenantContext.get()));
    }

    @AuditLog(action = "STOP_TASK", resourceType = "Task", resourceId = "#id")
    @PostMapping("/{id}/stop")
    public ResponseEntity<?> stop(@PathVariable Long id) {
        taskService.stopMine(id, AuthContext.getUsername(), TenantContext.get());
        return ok();
    }
}
