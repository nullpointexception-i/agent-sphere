package com.buukle.agent.application.controller;

import com.buukle.agent.application.dtvo.AddApplicationMemberDTO;
import com.buukle.agent.application.dtvo.ApplicationInstanceCandidateVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceEnsureItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceReferenceVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceRepairItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceTemplateDTO;
import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.dtvo.ApplicationMemberRoleDTO;
import com.buukle.agent.application.dtvo.ApplicationMemberVO;
import com.buukle.agent.application.dtvo.ApplicationRunVO;
import com.buukle.agent.application.dtvo.ApplicationSceneStatusDTO;
import com.buukle.agent.application.dtvo.ApplicationSceneValidateDTO;
import com.buukle.agent.application.dtvo.ApplicationSceneValidationVO;
import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationStatusDTO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.dtvo.BindApplicationInstanceDTO;
import com.buukle.agent.application.dtvo.enums.ApplicationMemberRole;
import com.buukle.agent.application.dtvo.CreateApplicationDTO;
import com.buukle.agent.application.dtvo.CreateApplicationSceneDTO;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.ApplicationManageService;
import com.buukle.agent.application.service.ApplicationRunService;
import com.buukle.agent.common.annotation.AuditLog;
import com.buukle.agent.common.annotation.RequirePermission;
import com.buukle.agent.common.constant.ApiPrefix;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.context.WithTenant;
import com.buukle.agent.common.util.BaseController;
import com.buukle.agent.common.util.PageResult;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@WithTenant
@RequestMapping(ApiPrefix.V1 + "/application/manage")
@RequiredArgsConstructor
public class ApplicationManageController extends BaseController {

    private final ApplicationManageService applicationManageService;
    private final ApplicationRunService applicationRunService;
    private final ApplicationInstanceService applicationInstanceService;

    @GetMapping("/apps")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<PageResult<ApplicationVO>> page(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String appType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String visibility,
            @RequestParam(required = false) String ownerScope,
            @RequestParam(required = false) Long ownerUserId,
            @RequestParam(required = false) Boolean includeSystem,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        return ok(applicationManageService.page(keyword, appType, status, visibility,
                ownerScope, ownerUserId, includeSystem, page, pageSize));
    }

    @GetMapping("/apps/{id}")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<ApplicationVO> detail(@PathVariable Long id) {
        return ok(applicationManageService.detail(id));
    }

    @PostMapping("/apps")
    @RequirePermission(PermissionCodes.APPLICATION_CREATE)
    @AuditLog(action = "CREATE", resourceType = "Application", resourceId = "#result?.body")
    public ResponseEntity<Long> create(@Valid @RequestBody CreateApplicationDTO dto) {
        return created(applicationManageService.create(dto));
    }

    @PutMapping("/apps/{id}")
    @RequirePermission(PermissionCodes.APPLICATION_UPDATE)
    @AuditLog(action = "UPDATE", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<?> update(@PathVariable Long id,
                                    @Valid @RequestBody CreateApplicationDTO dto) {
        applicationManageService.update(id, dto);
        return ok();
    }

    @PatchMapping("/apps/{id}/status")
    @RequirePermission(PermissionCodes.APPLICATION_UPDATE)
    @AuditLog(action = "STATUS", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<?> changeStatus(@PathVariable Long id,
                                          @Valid @RequestBody ApplicationStatusDTO dto) {
        applicationManageService.changeStatus(id, dto.getStatus());
        return ok();
    }

    @DeleteMapping("/apps/{id}")
    @RequirePermission(PermissionCodes.APPLICATION_DELETE)
    @AuditLog(action = "DELETE", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        applicationManageService.delete(id);
        return deleted();
    }

    @GetMapping("/members/roles")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<List<String>> memberRoles() {
        return ok(ApplicationMemberRole.codes());
    }

    @GetMapping("/apps/{id}/members")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<List<ApplicationMemberVO>> members(@PathVariable Long id) {
        return ok(applicationManageService.members(id));
    }

    @PostMapping("/apps/{id}/members")
    @RequirePermission(PermissionCodes.APPLICATION_MEMBER_MANAGE)
    @AuditLog(action = "MEMBER_ADD", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<?> addMember(@PathVariable Long id,
                                       @Valid @RequestBody AddApplicationMemberDTO dto) {
        applicationManageService.addMember(id, dto.getUserId(), dto.getMemberRole());
        return ok();
    }

    @PatchMapping("/apps/{id}/members/{userId}")
    @RequirePermission(PermissionCodes.APPLICATION_MEMBER_MANAGE)
    @AuditLog(action = "MEMBER_ROLE", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<?> updateMemberRole(@PathVariable Long id,
                                              @PathVariable Long userId,
                                              @RequestBody ApplicationMemberRoleDTO dto) {
        applicationManageService.updateMemberRole(id, userId, dto);
        return ok();
    }

    @DeleteMapping("/apps/{id}/members/{userId}")
    @RequirePermission(PermissionCodes.APPLICATION_MEMBER_MANAGE)
    @AuditLog(action = "MEMBER_REMOVE", resourceType = "Application", resourceId = "#id")
    public ResponseEntity<?> removeMember(@PathVariable Long id,
                                          @PathVariable Long userId) {
        applicationManageService.removeMember(id, userId);
        return deleted();
    }

    @GetMapping("/apps/{id}/scenes")
    @RequirePermission(PermissionCodes.APPLICATION_SCENE_READ)
    public ResponseEntity<List<ApplicationSceneVO>> scenes(
            @PathVariable Long id,
            @RequestParam(defaultValue = "true") boolean includeDisabled) {
        return ok(applicationManageService.scenes(id, includeDisabled));
    }

    @PostMapping("/apps/{id}/scenes")
    @RequirePermission(PermissionCodes.APPLICATION_SCENE_CREATE)
    @AuditLog(action = "SCENE_CREATE", resourceType = "ApplicationScene", resourceId = "#result?.body")
    public ResponseEntity<Long> createScene(@PathVariable Long id,
                                            @Valid @RequestBody CreateApplicationSceneDTO dto) {
        return created(applicationManageService.createScene(id, dto));
    }

    @PutMapping("/scenes/{sceneId}")
    @RequirePermission(PermissionCodes.APPLICATION_SCENE_UPDATE)
    @AuditLog(action = "SCENE_UPDATE", resourceType = "ApplicationScene", resourceId = "#sceneId")
    public ResponseEntity<?> updateScene(@PathVariable Long sceneId,
                                         @Valid @RequestBody CreateApplicationSceneDTO dto) {
        applicationManageService.updateScene(sceneId, dto);
        return ok();
    }

    @PatchMapping("/scenes/{sceneId}/status")
    @RequirePermission(PermissionCodes.APPLICATION_SCENE_UPDATE)
    @AuditLog(action = "SCENE_STATUS", resourceType = "ApplicationScene", resourceId = "#sceneId")
    public ResponseEntity<?> changeSceneStatus(
            @PathVariable Long sceneId,
            @Valid @RequestBody ApplicationSceneStatusDTO dto) {
        applicationManageService.changeSceneStatus(sceneId, dto.getStatus());
        return ok();
    }

    @DeleteMapping("/scenes/{sceneId}")
    @RequirePermission(PermissionCodes.APPLICATION_SCENE_DELETE)
    @AuditLog(action = "SCENE_DELETE", resourceType = "ApplicationScene", resourceId = "#sceneId")
    public ResponseEntity<?> deleteScene(@PathVariable Long sceneId) {
        applicationManageService.deleteScene(sceneId);
        return deleted();
    }

    @PostMapping("/apps/{id}/scenes/validate")
    @RequirePermission(PermissionCodes.APPLICATION_SCENE_VALIDATE)
    public ResponseEntity<ApplicationSceneValidationVO> validateNewScene(
            @PathVariable Long id,
            @RequestBody(required = false) ApplicationSceneValidateDTO dto) {
        return ok(applicationManageService.validateScene(id, null, dto));
    }

    @PostMapping("/scenes/{sceneId}/validate")
    @RequirePermission(PermissionCodes.APPLICATION_SCENE_VALIDATE)
    public ResponseEntity<ApplicationSceneValidationVO> validateScene(
            @PathVariable Long sceneId,
            @RequestBody(required = false) ApplicationSceneValidateDTO dto) {
        return ok(applicationManageService.validateScene(null, sceneId, dto));
    }

    @GetMapping("/runs")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<PageResult<ApplicationRunVO>> runs(
            @RequestParam(required = false) Long applicationId,
            @RequestParam(required = false) Long sceneId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        return ok(applicationRunService.page(applicationId, sceneId, page, pageSize));
    }

    @GetMapping("/apps/{appId}/scenes/{sceneId}/instance")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<ApplicationInstanceVO> sceneInstance(
            @PathVariable Long appId, @PathVariable Long sceneId) {
        ApplicationInstanceVO current = applicationInstanceService.current(appId, sceneId);
        if (current != null) {
            return ok(current);
        }
        return ok(new ApplicationInstanceVO(null, appId, sceneId, null, null,
                null, null, null, null, null, null, "UNBOUND",
                null, null, null, null));
    }

    @GetMapping("/apps/{appId}/scenes/{sceneId}/instance/candidates")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<List<ApplicationInstanceCandidateVO>> sceneInstanceCandidates(
            @PathVariable Long appId, @PathVariable Long sceneId) {
        return ok(applicationInstanceService.candidates(appId, sceneId));
    }

    @PutMapping("/apps/{appId}/scenes/{sceneId}/instance")
    @RequirePermission(PermissionCodes.APPLICATION_UPDATE)
    @AuditLog(action = "SCENE_INSTANCE_BIND", resourceType = "ApplicationScene",
            resourceId = "#sceneId")
    public ResponseEntity<ApplicationInstanceVO> bindSceneInstance(
            @PathVariable Long appId,
            @PathVariable Long sceneId,
            @Valid @RequestBody BindApplicationInstanceDTO dto) {
        return ok(applicationInstanceService.bind(appId, sceneId, dto.instanceId()));
    }

    @PostMapping("/instances/ensure")
    @RequirePermission(PermissionCodes.APPLICATION_UPDATE)
    public ResponseEntity<List<ApplicationInstanceEnsureItemVO>> ensureInstances(
            @RequestParam(defaultValue = "true") boolean dryRun) {
        return ok(applicationInstanceService.ensureAll(dryRun));
    }

    @PutMapping("/apps/{appId}/scenes/{sceneId}/instance/template")
    @RequirePermission(PermissionCodes.APPLICATION_UPDATE)
    @AuditLog(action = "SCENE_INSTANCE_TEMPLATE", resourceType = "ApplicationScene",
            resourceId = "#sceneId")
    public ResponseEntity<ApplicationInstanceVO> saveSceneInstanceTemplate(
            @PathVariable Long appId,
            @PathVariable Long sceneId,
            @Valid @RequestBody ApplicationInstanceTemplateDTO dto) {
        return ok(applicationInstanceService.saveTemplate(appId, sceneId, dto));
    }

    @PostMapping("/apps/{appId}/scenes/{sceneId}/instance/repair")
    @RequirePermission(PermissionCodes.APPLICATION_UPDATE)
    @AuditLog(action = "SCENE_INSTANCE_REPAIR", resourceType = "ApplicationScene",
            resourceId = "#sceneId")
    public ResponseEntity<ApplicationInstanceRepairItemVO> repairSceneInstance(
            @PathVariable Long appId,
            @PathVariable Long sceneId) {
        return ok(applicationInstanceService.repair(appId, sceneId));
    }

    @PostMapping("/instances/repair")
    @RequirePermission(PermissionCodes.APPLICATION_UPDATE)
    public ResponseEntity<List<ApplicationInstanceRepairItemVO>> repairInstances(
            @RequestParam(defaultValue = "true") boolean dryRun) {
        return ok(applicationInstanceService.repairAll(dryRun));
    }

    @PostMapping("/instances/references")
    @RequirePermission(PermissionCodes.APPLICATION_READ)
    public ResponseEntity<List<ApplicationInstanceReferenceVO>> instanceReferences(
            @RequestBody(required = false) List<Long> instanceIds) {
        return ok(applicationInstanceService.references(instanceIds));
    }
}
