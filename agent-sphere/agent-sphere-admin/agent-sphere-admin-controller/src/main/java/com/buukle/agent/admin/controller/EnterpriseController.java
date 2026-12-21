package com.buukle.agent.admin.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.dtvo.dto.TenantSaveReq;
import com.buukle.agent.admin.dtvo.vo.TenantVO;
import com.buukle.agent.admin.service.impl.TenantService;
import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.util.BaseController;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Platform-level enterprise management API. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/admin/enterprises")
@RequiredArgsConstructor
public class EnterpriseController extends BaseController {

    private final TenantService tenantService;

    @RequirePermission(PermissionCodes.ADMIN_ENTERPRISE_READ)
    @GetMapping
    public ResponseEntity<Page<TenantVO>> list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status) {
        return ok(tenantService.pageEnterprises(page, size, keyword, status));
    }

    @AuditLog(action = "CREATE", resourceType = "Enterprise", resourceId = "#result?.body?.id")
    @RequirePermission(PermissionCodes.ADMIN_ENTERPRISE_CREATE)
    @PostMapping
    public ResponseEntity<TenantVO> create(@Valid @RequestBody TenantSaveReq req) {
        return ok(tenantService.toVO(tenantService.createEnterprise(req)));
    }

    @AuditLog(action = "UPDATE", resourceType = "Enterprise", resourceId = "#id")
    @RequirePermission(PermissionCodes.ADMIN_ENTERPRISE_UPDATE)
    @PutMapping("/{id}")
    public ResponseEntity<TenantVO> update(@PathVariable Long id,
                                           @Valid @RequestBody TenantSaveReq req) {
        return ok(tenantService.toVO(tenantService.updateEnterprise(id, req)));
    }

    @AuditLog(action = "STATUS", resourceType = "Enterprise", resourceId = "#id")
    @RequirePermission(PermissionCodes.ADMIN_ENTERPRISE_UPDATE)
    @PutMapping("/{id}/status")
    public ResponseEntity<?> changeStatus(@PathVariable Long id, @RequestParam String status) {
        tenantService.changeEnterpriseStatus(id, status);
        return ok();
    }

    @AuditLog(action = "DELETE", resourceType = "Enterprise", resourceId = "#id")
    @RequirePermission(PermissionCodes.ADMIN_ENTERPRISE_DELETE)
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        tenantService.deleteEnterprise(id);
        return ok();
    }
}
