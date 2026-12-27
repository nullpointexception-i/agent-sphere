package com.buukle.agent.instance.controller;



import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.dto.SetModelRouteDTO;
import com.buukle.agent.instance.service.InstanceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping(ApiPrefix.V1 + "/instance/instances")
@RequiredArgsConstructor
@WithTenant
public class InstanceController extends BaseController {
    private final InstanceService instanceService;

    @AuditLog(action = "CREATE", resourceType = "Instance", resourceId = "#result?.body?.id")
    @RequirePermission(PermissionCodes.INSTANCE_CREATE)
    @PostMapping
    public ResponseEntity<?> create(@Valid @RequestBody CreateInstanceDTO dto,
                                    @RequestParam(required = false) String scope) {
        if (ResourceScope.isShared(scope) && !canManageSharedInstances()) {
            return ResponseEntity.status(403).build();
        }
        dto.setOwnerScope(scope == null || scope.isBlank()
                ? ResourceScope.USER
                : scope.trim().toUpperCase(Locale.ROOT));
        return created(instanceService.createInstance(dto));
    }

    private static boolean canManageSharedInstances() {
        return AuthContext.isSuperAdmin() || AuthContext.hasPermission(PermissionCodes.INSTANCE_TENANT);
    }

    @GetMapping("/all")
    public ResponseEntity<?> listAll() {
        return ok(instanceService.listInstances(null, null, null));
    }

    /** Chat instances available to the current user in the embedded widget (personal + enterprise shared). */
    @GetMapping("/chat-available")
    public ResponseEntity<?> listChatAvailable() {
        return ok(instanceService.listAccessibleChatInstances());
    }

    @GetMapping("/latest/{n}")
    public ResponseEntity<?> listLatest(@PathVariable int n) {
        return ok(instanceService.listLatestNInstances(n));
    }

    @GetMapping
    public ResponseEntity<?> list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startTime,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endTime,
            @RequestParam(required = false) String instanceRole,
            @RequestParam(required = false) String scope) {
        if (ResourceScope.isShared(scope) && !canManageSharedInstances()) {
            return ResponseEntity.status(403).build();
        }
        return ok(instanceService.pageInstances(page, size, keyword, startTime, endTime, instanceRole, scope));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> get(@PathVariable Long id) {
        return ok(instanceService.getInstance(id));
    }

    @AuditLog(action = "UPDATE", resourceType = "Instance", resourceId = "#id")
    @RequirePermission(PermissionCodes.INSTANCE_UPDATE)
    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @Valid @RequestBody CreateInstanceDTO dto) {
        return ok(instanceService.updateInstance(id, dto));
    }

    @AuditLog(action = "SET_MODEL_ROUTE", resourceType = "Instance", resourceId = "#id")
    @RequirePermission(PermissionCodes.INSTANCE_BIND_MODEL)
    @PutMapping("/{id}/model-route")
    public ResponseEntity<?> setModelRoute(@PathVariable Long id, @RequestBody SetModelRouteDTO dto) {
        return ok(instanceService.setModelRoute(id, dto.getModelRouteId()));
    }

    @AuditLog(action = "DELETE", resourceType = "Instance", resourceId = "#id")
    @RequirePermission(PermissionCodes.INSTANCE_DELETE)
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        instanceService.deleteInstance(id);
        return ok();
    }

    @AuditLog(action = "BATCH_DELETE", resourceType = "Instance", resourceId = "#ids?.toString()")
    @RequirePermission(PermissionCodes.INSTANCE_DELETE)
    @DeleteMapping("/batch")
    public ResponseEntity<?> batchDelete(@RequestBody List<Long> ids) {
        instanceService.batchDeleteInstances(ids);
        return ok();
    }
}
