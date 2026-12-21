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

/** Enterprise-scoped organization tree API. */
@RestController
@RequestMapping(ApiPrefix.V1 + "/enterprise/organizations")
@RequiredArgsConstructor
public class OrganizationController extends BaseController {

    private final TenantService tenantService;

    @RequirePermission(PermissionCodes.ADMIN_ORGANIZATION_READ)
    @GetMapping
    public ResponseEntity<Page<TenantVO>> list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) Long parentId,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean all) {
        return ok(tenantService.pageOrganizations(
                page, size, parentId, keyword, status, Boolean.TRUE.equals(all)));
    }

    @AuditLog(action = "CREATE", resourceType = "Organization", resourceId = "#result?.body?.id")
    @RequirePermission(
            value = {PermissionCodes.ADMIN_ORGANIZATION_CREATE, PermissionCodes.ORG_CREATE_CHILD},
            mode = RequirePermission.MatchMode.OR)
    @PostMapping
    public ResponseEntity<TenantVO> create(@Valid @RequestBody TenantSaveReq req) {
        return ok(tenantService.toVO(tenantService.createOrganization(req.getPid(), req)));
    }

    @AuditLog(action = "UPDATE", resourceType = "Organization", resourceId = "#id")
    @RequirePermission(PermissionCodes.ADMIN_ORGANIZATION_UPDATE)
    @PutMapping("/{id}")
    public ResponseEntity<TenantVO> update(@PathVariable Long id,
                                           @Valid @RequestBody TenantSaveReq req) {
        return ok(tenantService.toVO(tenantService.updateOrganization(id, req)));
    }

    @AuditLog(action = "STATUS", resourceType = "Organization", resourceId = "#id")
    @RequirePermission(PermissionCodes.ADMIN_ORGANIZATION_UPDATE)
    @PutMapping("/{id}/status")
    public ResponseEntity<?> changeStatus(@PathVariable Long id, @RequestParam String status) {
        tenantService.changeOrganizationStatus(id, status);
        return ok();
    }

    @AuditLog(action = "DELETE", resourceType = "Organization", resourceId = "#id")
    @RequirePermission(
            value = {PermissionCodes.ADMIN_ORGANIZATION_DELETE, PermissionCodes.ORG_CREATE_CHILD},
            mode = RequirePermission.MatchMode.OR)
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        tenantService.deleteOrganization(id);
        return ok();
    }
}
