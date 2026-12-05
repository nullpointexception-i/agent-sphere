package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.RegisterDesktopDeviceDTO;
import com.buukle.agent.device.service.DeviceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Device self-registration API.
 *
 * <p>The desktop registers itself on login; the console uses the device connection CRUD API.
 */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices")
@WithTenant
@RequiredArgsConstructor
public class DesktopDeviceController extends BaseController {

    private final DeviceService deviceService;

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterDesktopDeviceDTO dto) {
        return created(deviceService.register(dto));
    }
}
