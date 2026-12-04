package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.CreateDeviceConnectionDTO;
import com.buukle.agent.device.dtvo.dto.RegisterDesktopDeviceDTO;
import com.buukle.agent.device.dtvo.enums.DeviceConnectionKind;
import com.buukle.agent.device.service.DeviceConnectionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Device-facing API for local tools.
 *
 * <p>The desktop registers itself on login; the console may also create the connection.
 * The legacy /devices endpoints remain for task/avatar compatibility.
 */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices")
@WithTenant
@RequiredArgsConstructor
public class DesktopDeviceController extends BaseController {

    private static final String DEFAULT_DEVICE_NAME = "AgentSphere Desktop";
    private static final String DEFAULT_KIND = DeviceConnectionKind.OPENCODE;

    private final DeviceConnectionService deviceConnectionService;

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterDesktopDeviceDTO dto) {
        CreateDeviceConnectionDTO create = new CreateDeviceConnectionDTO();
        create.setDeviceKey(dto.getDeviceKey());
        create.setName(dto.getName() == null || dto.getName().isBlank()
                ? DEFAULT_DEVICE_NAME : dto.getName());
        create.setConnectionKind(DEFAULT_KIND);
        create.setOs(dto.getOs());
        create.setArch(dto.getArch());
        create.setAppVersion(dto.getAppVersion());
        return created(deviceConnectionService.create(create));
    }

    @GetMapping
    public ResponseEntity<?> list() {
        return ok(deviceConnectionService.list());
    }
}
