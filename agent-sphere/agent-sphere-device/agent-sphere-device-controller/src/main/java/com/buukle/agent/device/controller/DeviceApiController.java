package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.DeviceHeartbeatDTO;
import com.buukle.agent.device.service.DeviceAuthInterceptor;
import com.buukle.agent.device.service.DeviceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Device-token API: device presence independent of runtime connections. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/device-api")
@RequiredArgsConstructor
public class DeviceApiController extends BaseController {

    private final DeviceService deviceService;

    @PostMapping("/heartbeat")
    public ResponseEntity<?> heartbeat(
            @RequestAttribute(DeviceAuthInterceptor.DEVICE_ID_ATTR) Long deviceId,
            @Valid @RequestBody DeviceHeartbeatDTO dto) {
        return ok(deviceService.heartbeat(deviceId, dto));
    }
}
