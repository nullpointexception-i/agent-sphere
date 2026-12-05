package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.service.DeviceService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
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
}
