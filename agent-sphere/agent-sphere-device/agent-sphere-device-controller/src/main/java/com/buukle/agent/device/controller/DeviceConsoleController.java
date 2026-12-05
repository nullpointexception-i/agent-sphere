package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.UpdateDeviceToolAuthorizationDTO;
import com.buukle.agent.device.service.DeviceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Console API: devices with their independent connections and driver states. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices")
@WithTenant
@RequiredArgsConstructor
public class DeviceConsoleController extends BaseController {

    private final DeviceService deviceService;

    @GetMapping("/summary")
    public ResponseEntity<?> summary() {
        return ok(deviceService.list());
    }

    @AuditLog(action = "UPDATE_TOOL_AUTHORIZATION", resourceType = "AgentDevice",
            resourceId = "#deviceId")
    @PatchMapping("/{deviceId}/tool-authorization")
    public ResponseEntity<?> updateToolAuthorization(
            @PathVariable Long deviceId,
            @Valid @RequestBody UpdateDeviceToolAuthorizationDTO dto) {
        return ok(deviceService.updateToolAuthorization(deviceId, dto.getToolAuthorization()));
    }
}
