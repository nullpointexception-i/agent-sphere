package com.buukle.agent.device.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolManifest;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.device.dtvo.dto.DeviceConnectionHeartbeatDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskChunkDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskCompleteDTO;
import com.buukle.agent.device.dtvo.dto.DeviceTaskFailDTO;
import com.buukle.agent.device.service.DeviceConnectionAuthInterceptor;
import com.buukle.agent.device.service.DeviceConnectionService;
import com.buukle.agent.device.service.DeviceConnectionStreamService;
import com.buukle.agent.device.service.DeviceTaskService;
import com.buukle.agent.device.service.DeviceToolRegistryService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;

/** Device-token endpoints used by the desktop runtime connector. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/devices/me")
@RequiredArgsConstructor
public class DeviceConnectionDeviceController extends BaseController {

    private final DeviceConnectionService deviceConnectionService;
    private final DeviceTaskService deviceTaskService;
    private final DeviceConnectionStreamService streamService;
    private final DeviceToolRegistryService deviceToolRegistryService;

    @GetMapping
    public ResponseEntity<?> me(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId) {
        return ok(deviceConnectionService.me(connectionId));
    }

    @PostMapping("/heartbeat")
    public ResponseEntity<?> heartbeat(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @Valid @RequestBody DeviceConnectionHeartbeatDTO dto) {
        return ok(deviceConnectionService.heartbeat(connectionId, dto));
    }

    @GetMapping("/stream")
    public SseEmitter stream(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache, no-transform");
        response.setHeader("X-Accel-Buffering", "no");
        return streamService.register(connectionId);
    }

    @PutMapping("/tools")
    public ResponseEntity<?> registerTools(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @RequestBody List<LocalToolManifest> manifests) {
        return ok(deviceToolRegistryService.register(connectionId, manifests));
    }

    @GetMapping("/tools")
    public ResponseEntity<?> tools(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId) {
        return ok(deviceToolRegistryService.listByConnection(connectionId));
    }

    @GetMapping("/tasks")
    public ResponseEntity<?> tasks(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @RequestParam(required = false) List<String> status) {
        return ok(deviceTaskService.list(connectionId, status));
    }

    @PostMapping("/tasks/{id}/ack")
    public ResponseEntity<?> ack(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @PathVariable Long id) {
        return ok(deviceTaskService.ack(connectionId, id));
    }

    @PostMapping("/tasks/{id}/chunk")
    public ResponseEntity<?> chunk(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @PathVariable Long id,
            @Valid @RequestBody DeviceTaskChunkDTO dto) {
        deviceTaskService.chunk(connectionId, id, dto);
        return ok(null);
    }

    @PostMapping("/tasks/{id}/complete")
    public ResponseEntity<?> complete(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @PathVariable Long id,
            @Valid @RequestBody DeviceTaskCompleteDTO dto) {
        deviceTaskService.complete(connectionId, id, dto);
        return ok(null);
    }

    @PostMapping("/tasks/{id}/fail")
    public ResponseEntity<?> fail(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @PathVariable Long id,
            @Valid @RequestBody DeviceTaskFailDTO dto) {
        deviceTaskService.fail(connectionId, id, dto);
        return ok(null);
    }

    @PostMapping("/tasks/{id}/cancel")
    public ResponseEntity<?> cancel(
            @RequestAttribute(DeviceConnectionAuthInterceptor.CONNECTION_ATTR) Long connectionId,
            @PathVariable Long id) {
        deviceTaskService.cancel(connectionId, id);
        return ok(null);
    }
}
