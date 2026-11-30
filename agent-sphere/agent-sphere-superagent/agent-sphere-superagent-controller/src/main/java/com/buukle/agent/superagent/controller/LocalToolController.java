package com.buukle.agent.superagent.controller;

import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.localtool.LocalToolVO;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.superagent.service.LocalToolRegistryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Console-facing catalog of local tools registered by desktop runtimes. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/local-tools")
@WithTenant
@RequiredArgsConstructor
public class LocalToolController extends BaseController {

    private final LocalToolRegistryService registryService;

    @RequirePermission(PermissionCodes.SUPER_AGENT_READ)
    @GetMapping
    public ResponseEntity<?> list(@RequestParam Long runtimeId) {
        List<LocalToolVO> tools = registryService.listByRuntime(runtimeId);
        return ok(tools);
    }

    /** Logical tool catalog across the caller's devices; used by instance capability binding. */
    @GetMapping("/catalog")
    public ResponseEntity<?> catalog() {
        return ok(registryService.listByOwner(com.buukle.agent.common.context.AuthContext.getUsername()));
    }

    @RequirePermission(PermissionCodes.SUPER_AGENT_READ)
    @GetMapping("/{id}")
    public ResponseEntity<?> get(@PathVariable Long id) {
        LocalToolVO tool = registryService.get(id);
        return tool == null ? ResponseEntity.notFound().build() : ok(tool);
    }
}
