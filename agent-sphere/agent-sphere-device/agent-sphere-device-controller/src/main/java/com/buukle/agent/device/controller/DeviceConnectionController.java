package com.buukle.agent.device.controller;

import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.CreateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.dto.UpdateDeviceConnectionDTO;
import com.buukle.agent.device.service.DeviceConnectionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Console management of device connections. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices")
@WithTenant
@RequiredArgsConstructor
public class DeviceConnectionController extends BaseController {

    private final DeviceConnectionService deviceConnectionService;

    @AuditLog(action = "CREATE", resourceType = "DeviceConnection",
            resourceId = "#result?.body?.id")
    @RequirePermission(PermissionCodes.SUPER_AGENT_UPDATE)
    @PostMapping
    public ResponseEntity<?> create(@Valid @RequestBody CreateDeviceConnectionDTO dto) {
        return created(deviceConnectionService.create(dto));
    }

    @RequirePermission(PermissionCodes.SUPER_AGENT_READ)
    @GetMapping
    public ResponseEntity<?> list() {
        return ok(deviceConnectionService.list());
    }

    @AuditLog(action = "UPDATE", resourceType = "DeviceConnection", resourceId = "#id")
    @RequirePermission(PermissionCodes.SUPER_AGENT_UPDATE)
    @PatchMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id,
                                    @RequestBody UpdateDeviceConnectionDTO dto) {
        return ok(deviceConnectionService.update(id, dto));
    }

    @AuditLog(action = "ROTATE_TOKEN", resourceType = "DeviceConnection", resourceId = "#id")
    @RequirePermission(PermissionCodes.SUPER_AGENT_UPDATE)
    @PostMapping("/{id}/token")
    public ResponseEntity<?> rotateToken(@PathVariable Long id) {
        return ok(deviceConnectionService.rotateToken(id));
    }

    @AuditLog(action = "DELETE", resourceType = "DeviceConnection", resourceId = "#id")
    @RequirePermission(PermissionCodes.SUPER_AGENT_UPDATE)
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        deviceConnectionService.delete(id);
        return ok(null);
    }
}
