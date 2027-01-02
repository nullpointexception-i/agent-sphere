package com.buukle.agent.application.controller;

import com.buukle.agent.application.domain.ApplicationSigningCredential;
import com.buukle.agent.application.dtvo.ApplicationSigningCredentialVO;
import com.buukle.agent.application.dtvo.ApplicationSigningDTO;
import com.buukle.agent.application.dtvo.ApplicationSigningVO;
import com.buukle.agent.application.service.ApplicationSigningService;
import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@WithTenant
@RequestMapping(ApiPrefix.V1 + "/application/manage/apps/{id}/signing")
@RequiredArgsConstructor
public class ApplicationSigningController extends BaseController {
    private final ApplicationSigningService signing;

    @GetMapping
    @RequirePermission(PermissionCodes.APPLICATION_TENANT_MANAGE)
    public ResponseEntity<ApplicationSigningVO> detail(@PathVariable Long id) {
        return ok(signing.detail(id));
    }

    @PostMapping("/credentials/{credential}/reveal")
    @RequirePermission(PermissionCodes.APPLICATION_TENANT_MANAGE)
    @AuditLog(action = "REVEAL_SIGNING_CREDENTIAL", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<ApplicationSigningCredentialVO> reveal(
            @PathVariable Long id,
            @PathVariable ApplicationSigningCredential credential, @RequestParam long revision) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(signing.reveal(id, credential, revision));
    }

    @PutMapping
    @RequirePermission(PermissionCodes.APPLICATION_TENANT_MANAGE)
    @AuditLog(action = "UPDATE_SIGNING", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<ApplicationSigningVO> save(@PathVariable Long id,
                                                    @Valid @RequestBody ApplicationSigningDTO dto) {
        return ok(signing.save(id, dto));
    }
}
