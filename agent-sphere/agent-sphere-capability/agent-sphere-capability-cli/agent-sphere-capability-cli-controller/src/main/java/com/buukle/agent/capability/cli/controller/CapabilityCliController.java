package com.buukle.agent.capability.cli.controller;

import com.buukle.agent.capability.cli.dtvo.dto.BatchUpdateCliStatusDTO;
import com.buukle.agent.capability.cli.dtvo.dto.CreateCliDTO;
import com.buukle.agent.capability.cli.dtvo.dto.UpdateCliStatusDTO;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncTriggerEnum;
import com.buukle.agent.capability.cli.service.CapabilityCliService;
import com.buukle.agent.capability.cli.service.CliHubService;
import com.buukle.agent.capability.cli.service.impl.CliSyncRunner;
import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping(ApiPrefix.V1 + "/capability/cli")
@WithTenant
public class CapabilityCliController extends BaseController {
    private final CapabilityCliService capabilityCliService;
    private final CliHubService cliHubService;
    private final CliSyncRunner cliSyncRunner;

    @org.springframework.beans.factory.annotation.Autowired
    public CapabilityCliController(CapabilityCliService capabilityCliService,
                                   CliHubService cliHubService,
                                   CliSyncRunner cliSyncRunner) {
        this.capabilityCliService = capabilityCliService;
        this.cliHubService = cliHubService;
        this.cliSyncRunner = cliSyncRunner;
    }

    /** Backward-compatible constructor for CRUD-only wiring. */
    public CapabilityCliController(CapabilityCliService capabilityCliService) {
        this(capabilityCliService, null, null);
    }

    @AuditLog(action = "CREATE", resourceType = "Capability", resourceId = "#result?.body?.id")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_CREATE)
    @PostMapping
    public ResponseEntity<?> create(@Valid @RequestBody CreateCliDTO dto) {
        return created(capabilityCliService.createCli(dto));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> get(@PathVariable Long id) {
        return ok(capabilityCliService.getCli(id));
    }

    @GetMapping
    public ResponseEntity<?> list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startTime,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endTime) {
        return ok(capabilityCliService.pageClis(page, size, keyword, startTime, endTime));
    }

    @AuditLog(action = "UPDATE", resourceType = "Capability", resourceId = "#id")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_UPDATE)
    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @Valid @RequestBody CreateCliDTO dto) {
        return ok(capabilityCliService.updateCli(id, dto));
    }

    @AuditLog(action = "DELETE", resourceType = "Capability", resourceId = "#id")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_DELETE)
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        capabilityCliService.deleteCli(id);
        return ok();
    }

    @AuditLog(action = "BATCH_DELETE", resourceType = "Capability", resourceId = "#ids?.toString()")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_DELETE)
    @DeleteMapping("/batch")
    public ResponseEntity<?> batchDelete(@RequestBody List<Long> ids) {
        capabilityCliService.batchDeleteCli(ids);
        return ok();
    }

    @AuditLog(action = "UPDATE_STATUS", resourceType = "Capability", resourceId = "#id")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_UPDATE)
    @PutMapping("/{id}/status")
    public ResponseEntity<?> updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateCliStatusDTO dto) {
        return ok(capabilityCliService.updateStatus(id, dto.getStatus()));
    }

    @AuditLog(action = "BATCH_UPDATE_STATUS", resourceType = "Capability", resourceId = "#dto?.ids?.toString()")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_UPDATE)
    @PostMapping("/batch/status")
    public ResponseEntity<?> batchUpdateStatus(@Valid @RequestBody BatchUpdateCliStatusDTO dto) {
        capabilityCliService.batchUpdateStatus(dto.getIds(), dto.getStatus());
        return ok();
    }

    @AuditLog(action = "PUBLISH", resourceType = "Capability", resourceId = "#id")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_PUBLISH)
    @PostMapping("/{id}/publish")
    public ResponseEntity<?> publish(@PathVariable Long id,
                                     @RequestParam(required = false) String publishScope,
                                     @RequestBody(required = false) Map<String, Object> body) {
        String scope = publishScope;
        if (scope == null && body != null) {
            Object bodyScope = body.containsKey("publishScope") ? body.get("publishScope") : body.get("scopeKind");
            if (bodyScope != null && !String.valueOf(bodyScope).isBlank()) {
                scope = String.valueOf(bodyScope);
            }
        }
        return ok(cliHubService.publish(id, scope));
    }

    @AuditLog(action = "WITHDRAW", resourceType = "Capability", resourceId = "#id")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_PUBLISH)
    @PostMapping("/{id}/withdraw")
    public ResponseEntity<?> withdraw(@PathVariable Long id) {
        cliHubService.withdraw(id);
        return ok();
    }

    @GetMapping("/{id}/publish-state")
    public ResponseEntity<?> publishState(@PathVariable Long id) {
        return ok(cliHubService.publishState(id));
    }

    @AuditLog(action = "UPDATE_AUTO_UPDATE", resourceType = "Capability", resourceId = "#id")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_UPDATE)
    @PutMapping("/{id}/auto-update")
    public ResponseEntity<?> setAutoUpdate(@PathVariable Long id,
                                           @RequestBody(required = false) Map<String, Object> body) {
        boolean enabled = false;
        if (body != null) {
            Object value = body.containsKey("autoUpdate") ? body.get("autoUpdate") : body.get("enabled");
            enabled = Boolean.TRUE.equals(value) || "true".equalsIgnoreCase(String.valueOf(value));
        }
        return ok(capabilityCliService.setAutoUpdate(id, enabled));
    }

    @GetMapping("/hub")
    public ResponseEntity<?> hub(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String scopeKind) {
        return ok(cliHubService.pageHubClis(page, size, keyword, scopeKind));
    }

    @GetMapping("/hub/followed")
    public ResponseEntity<?> followed() {
        return ok(cliHubService.listFollowed());
    }

    @GetMapping("/hub/{hubId}")
    public ResponseEntity<?> hubDetail(@PathVariable Long hubId) {
        return ok(cliHubService.getHub(hubId));
    }

    @RequirePermission(PermissionCodes.CAPABILITY_CLI_INSTALL)
    @PostMapping("/hub/{hubId}/follow")
    public ResponseEntity<?> follow(@PathVariable Long hubId) {
        cliHubService.follow(hubId);
        return ok(true);
    }

    @RequirePermission(PermissionCodes.CAPABILITY_CLI_INSTALL)
    @DeleteMapping("/hub/{hubId}/follow")
    public ResponseEntity<?> unfollow(@PathVariable Long hubId) {
        cliHubService.unfollow(hubId);
        return ok(true);
    }

    @AuditLog(action = "INSTALL", resourceType = "Capability", resourceId = "#hubId")
    @RequirePermission(PermissionCodes.CAPABILITY_CLI_INSTALL)
    @PostMapping("/hub/{hubId}/install")
    public ResponseEntity<?> install(@PathVariable Long hubId,
                                     @RequestBody(required = false) Map<String, Object> body) {
        boolean autoUpdate = false;
        if (body != null && body.get("autoUpdate") != null) {
            Object value = body.get("autoUpdate");
            autoUpdate = Boolean.TRUE.equals(value) || "true".equalsIgnoreCase(String.valueOf(value));
        }
        return created(cliHubService.install(hubId, autoUpdate));
    }

    @AuditLog(action = "SYNC", resourceType = "Capability")
    @RequirePermission(PermissionCodes.ADMIN_SETTINGS_UPDATE)
    @PostMapping("/sync-now")
    public ResponseEntity<?> syncNow() {
        return ok(cliSyncRunner.submitSync(CliSyncTriggerEnum.TRIGGER_MANUAL));
    }

    @RequirePermission(PermissionCodes.ADMIN_SETTINGS_READ)
    @GetMapping("/sync-runs/{id}")
    public ResponseEntity<?> syncRun(@PathVariable Long id) {
        var run = cliSyncRunner.getRun(id);
        return run == null ? ResponseEntity.notFound().build() : ResponseEntity.ok(run);
    }

    @RequirePermission(PermissionCodes.ADMIN_SETTINGS_READ)
    @GetMapping("/sync-runs")
    public ResponseEntity<?> syncRuns(@RequestParam(required = false) String triggerType,
                                      @RequestParam(required = false) String status,
                                      @RequestParam(defaultValue = "1") long page,
                                      @RequestParam(defaultValue = "10") long size) {
        return ok(cliSyncRunner.listRuns(triggerType, status, page, size));
    }
}
