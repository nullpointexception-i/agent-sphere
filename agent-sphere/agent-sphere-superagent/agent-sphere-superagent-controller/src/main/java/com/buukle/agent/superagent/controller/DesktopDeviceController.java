package com.buukle.agent.superagent.controller;

import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.superagent.dtvo.dto.CreateLocalRuntimeDTO;
import com.buukle.agent.superagent.dtvo.dto.RegisterDesktopDeviceDTO;
import com.buukle.agent.superagent.dtvo.enums.LocalRuntimeKind;
import com.buukle.agent.superagent.service.LocalRuntimeService;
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
 * <p>The desktop registers itself on login; callers never create or pick a "local runtime".
 * The legacy /local-runtimes endpoints remain for task/avatar compatibility.
 */
@RestController
@RequestMapping(ApiPrefix.V1 + "/desktop/devices")
@WithTenant
@RequiredArgsConstructor
public class DesktopDeviceController extends BaseController {

    private static final String DEFAULT_DEVICE_NAME = "AgentSphere Desktop";
    private static final String DEFAULT_KIND = LocalRuntimeKind.OPENCODE;

    private final LocalRuntimeService localRuntimeService;

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterDesktopDeviceDTO dto) {
        CreateLocalRuntimeDTO create = new CreateLocalRuntimeDTO();
        create.setDeviceKey(dto.getDeviceKey());
        create.setName(dto.getName() == null || dto.getName().isBlank()
                ? DEFAULT_DEVICE_NAME : dto.getName());
        create.setRuntimeKind(DEFAULT_KIND);
        create.setOs(dto.getOs());
        create.setArch(dto.getArch());
        create.setAppVersion(dto.getAppVersion());
        return created(localRuntimeService.create(create));
    }

    @GetMapping
    public ResponseEntity<?> list() {
        return ok(localRuntimeService.list());
    }
}
