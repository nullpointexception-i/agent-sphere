package com.buukle.agent.application.service.impl;

import com.buukle.agent.common.value.KeyedList;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationMember;
import com.buukle.agent.application.domain.BizApplicationRun;
import com.buukle.agent.application.domain.BizApplicationScene;
import com.buukle.agent.application.domain.SysI18nText;
import com.buukle.agent.application.dtvo.ApplicationMemberRoleDTO;
import com.buukle.agent.application.dtvo.ApplicationMemberVO;
import com.buukle.agent.application.dtvo.ApplicationSceneValidateDTO;
import com.buukle.agent.application.dtvo.ApplicationSceneValidationVO;
import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.dtvo.CreateApplicationDTO;
import com.buukle.agent.application.dtvo.CreateApplicationSceneDTO;
import com.buukle.agent.application.dtvo.enums.ApplicationMemberRole;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.repository.BizApplicationRunMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.application.repository.SysI18nTextMapper;
import com.buukle.agent.application.service.ApplicationManageService;
import com.buukle.agent.application.service.validation.SceneConfigValidator;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.support.ExternalAppRules;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.LocaleContext;
import com.buukle.agent.common.context.ResourceScopeContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/** Implementation of administrative application and scene management. */
@Service
@RequiredArgsConstructor
public class ApplicationManageServiceImpl implements ApplicationManageService {

    private static final String APP_TYPE_SYSTEM = "SYSTEM";
    private static final String APP_TYPE_EXTERNAL = "EXTERNAL";
    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_DISABLED = "DISABLED";
    private static final String VISIBILITY_TENANT = "TENANT";
    private static final String VISIBILITY_PRIVATE = "PRIVATE";
    private static final String ENTRY_MODE_MICRO = "MICRO";
    private static final String DEFAULT_MEMBER_ROLE = "MEMBER";
    private static final int MAX_PAGE_SIZE = 100;
    private static final Pattern APP_KEY = Pattern.compile("^[a-z][a-z0-9-]{0,63}$");
    private static final Pattern SCENE_KEY = Pattern.compile("^[a-z][a-z0-9-]{0,63}$");
    private static final Set<String> STATUSES = Set.of(STATUS_ACTIVE, STATUS_DISABLED);
    private static final Set<String> VISIBILITIES = Set.of(VISIBILITY_TENANT, VISIBILITY_PRIVATE);
    private static final Set<String> ACTIVE_RUN_STATUSES =
            Set.of("QUEUED", "RUNNING", "WAITING_APPROVAL");

    private final BizApplicationMapper applicationMapper;
    private final BizApplicationSceneMapper sceneMapper;
    private final BizApplicationMemberMapper memberMapper;
    private final BizApplicationRunMapper runMapper;
    private final SysI18nTextMapper i18nTextMapper;
    private final UserSpi userSpi;
    private final SceneConfigValidator sceneConfigValidator;
    private final ApplicationInstanceService applicationInstanceService;

    @Override
    public PageResult<ApplicationVO> page(String keyword, String appType, String status,
                                          String visibility, Long ownerUserId,
                                          Boolean includeSystem, int page, int pageSize) {
        return page(keyword, appType, status, visibility, null, ownerUserId,
                includeSystem, page, pageSize);
    }

    @Override
    public PageResult<ApplicationVO> page(String keyword, String appType, String status,
                                          String visibility, String ownerScope,
                                          Long ownerUserId,
                                          Boolean includeSystem, int page, int pageSize) {
        int size = Math.max(1, Math.min(pageSize, MAX_PAGE_SIZE));
        LambdaQueryWrapper<BizApplication> wrapper = manageWrapper();
        if (StringUtils.hasText(keyword)) {
            wrapper.and(w -> w.like(BizApplication::getName, keyword.trim())
                    .or().like(BizApplication::getAppKey, keyword.trim())
                    .or().like(BizApplication::getDescription, keyword.trim()));
        }
        if (StringUtils.hasText(appType)) {
            wrapper.eq(BizApplication::getAppType, appType.trim().toUpperCase(Locale.ROOT));
        }
        if (StringUtils.hasText(status)) {
            wrapper.eq(BizApplication::getStatus, status.trim().toUpperCase(Locale.ROOT));
        }
        if (StringUtils.hasText(visibility)) {
            wrapper.eq(BizApplication::getVisibility, visibility.trim().toUpperCase(Locale.ROOT));
        }
        if (StringUtils.hasText(ownerScope)) {
            wrapper.eq(BizApplication::getOwnerScope,
                    ResourceScope.normalize(ownerScope.trim()));
        }
        if (ownerUserId != null) {
            wrapper.eq(BizApplication::getOwnerUserId, ownerUserId);
        }
        if (Boolean.FALSE.equals(includeSystem)) {
            wrapper.ne(BizApplication::getAppType, APP_TYPE_SYSTEM);
        }
        wrapper.orderByAsc(BizApplication::getSortOrder).orderByDesc(BizApplication::getId);
        Page<BizApplication> result = applicationMapper.selectPage(Page.of(page, size), wrapper);
        ApplicationTexts texts = resolveApplicationTexts(result.getRecords());
        List<ApplicationVO> records = result.getRecords().stream()
                .map(app -> toVO(app, texts))
                .toList();
        return PageResult.of(records, result.getTotal(), page, size);
    }

    @Override
    public ApplicationVO detail(Long id) {
        BizApplication app = requireReadable(id);
        return toVO(app, resolveApplicationTexts(List.of(app)));
    }

    @Override
    @Transactional
    public Long create(CreateApplicationDTO dto) {
        if (dto == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "application payload is required");
        }
        Long tenantId = currentTenant();
        Long userId = currentUser();
        String appKey = trim(dto.getAppKey());
        if (!APP_KEY.matcher(appKey).matches()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "appKey must match ^[a-z][a-z0-9-]{0,63}$");
        }
        if (appKey.startsWith("system-")) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "system- prefix is reserved");
        }
        if (applicationMapper.selectCount(new LambdaQueryWrapper<BizApplication>()
                .eq(BizApplication::getTenantId, tenantId)
                .eq(BizApplication::getAppKey, appKey)) > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "application key already exists");
        }
        String appType = normalizeAppType(dto.getAppType());
        boolean external = APP_TYPE_EXTERNAL.equals(appType);
        if (external && !StringUtils.hasText(dto.getEntryUrl())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "entryUrl is required for external apps");
        }
        BizApplication app = new BizApplication();
        app.setTenantId(tenantId);
        app.setAppKey(appKey);
        app.setAppType(appType);
        app.setName(requiredName(dto.getName()));
        app.setNameKey(trimToNull(dto.getNameKey()));
        app.setDescription(dto.getDescription());
        app.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        app.setIcon(dto.getIcon());
        app.setDefaultLocale("zh-CN");
        app.setEntryMode(external
                ? defaultIfBlank(dto.getEntryMode(), ENTRY_MODE_MICRO).toUpperCase(Locale.ROOT)
                : "WORKBENCH");
        app.setEntryKey(trimToNull(dto.getEntryKey()));
        app.setEntryUrl(trimToNull(dto.getEntryUrl()));
        app.setActiveRule(external
                ? ExternalAppRules.normalizeActiveRule(dto.getActiveRule(), appKey)
                : trimToNull(dto.getActiveRule()));
        app.setAppVersion(trimToNull(dto.getAppVersion()));
        app.setCompatibleAs(trimToNull(dto.getCompatibleAs()));
        app.setAllowedOrigins(trimToNull(dto.getAllowedOrigins()));
        app.setHealthUrl(trimToNull(dto.getHealthUrl()));
        boolean tenantAdmin = canManageTenant();
        if (!tenantAdmin && dto.getOwnerUserId() != null
                && !userId.equals(dto.getOwnerUserId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "only tenant administrators can assign an owner");
        }
        String visibility = normalizeVisibility(dto.getVisibility(), tenantAdmin);
        app.setVisibility(visibility);
        app.setOwnerScope(resolveOwnerScope(dto.getOwnerScope(), visibility, tenantAdmin));
        app.setOwnerUserId(tenantAdmin
                ? resolveOwner(dto.getOwnerUserId(), userId) : userId);
        app.setSortOrder(normalizeSort(dto.getSortOrder()));
        app.setStatus(normalizeStatus(dto.getStatus()));
        app.setRemark(trimToNull(dto.getRemark()));
        app.setConfig(normalizeConfig(dto.getConfig()));
        validateSceneReference(null, app.getConfig());
        applicationMapper.insert(app);
        return app.getId();
    }

    @Override
    @Transactional
    public void update(Long id, CreateApplicationDTO dto) {
        BizApplication app = requireWritable(id);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application is immutable");
        }
        if (dto == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "application payload is required");
        }
        boolean external = APP_TYPE_EXTERNAL.equals(app.getAppType());
        if (external && !StringUtils.hasText(dto.getEntryUrl())
                && !StringUtils.hasText(app.getEntryUrl())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "entryUrl is required for external apps");
        }
        app.setName(requiredName(dto.getName()));
        app.setNameKey(trimToNull(dto.getNameKey()));
        app.setDescription(dto.getDescription());
        app.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        app.setIcon(dto.getIcon());
        if (external) {
            app.setEntryMode(defaultIfBlank(dto.getEntryMode(), app.getEntryMode())
                    .toUpperCase(Locale.ROOT));
            if (StringUtils.hasText(dto.getEntryUrl())) {
                app.setEntryUrl(dto.getEntryUrl().trim());
            }
            app.setActiveRule(ExternalAppRules.normalizeActiveRule(
                    StringUtils.hasText(dto.getActiveRule())
                            ? dto.getActiveRule() : app.getActiveRule(),
                    app.getAppKey()));
            app.setAppVersion(trimToNull(dto.getAppVersion()));
            app.setCompatibleAs(trimToNull(dto.getCompatibleAs()));
            app.setAllowedOrigins(trimToNull(dto.getAllowedOrigins()));
            app.setHealthUrl(trimToNull(dto.getHealthUrl()));
        }
        if (dto.getEntryKey() != null) {
            app.setEntryKey(trimToNull(dto.getEntryKey()));
        }
        boolean tenantAdmin = canManageTenant();
        String requestedVisibility = StringUtils.hasText(dto.getVisibility())
                ? normalizeVisibility(dto.getVisibility(), tenantAdmin) : null;
        if (!tenantAdmin) {
            if (VISIBILITY_TENANT.equals(app.getVisibility())
                    || VISIBILITY_TENANT.equals(requestedVisibility)) {
                throw new BizException(CommonErrorCode.FORBIDDEN,
                        "only tenant administrators can modify a tenant-visible application");
            }
            requestedVisibility = VISIBILITY_PRIVATE;
        }
        if (requestedVisibility != null) {
            app.setVisibility(requestedVisibility);
        }
        if (StringUtils.hasText(dto.getOwnerScope()) || requestedVisibility != null) {
            app.setOwnerScope(resolveOwnerScope(dto.getOwnerScope(),
                    app.getVisibility(), tenantAdmin));
        }
        if (dto.getOwnerUserId() != null && !dto.getOwnerUserId().equals(app.getOwnerUserId())) {
            if (!canManageTenant()) {
                throw new BizException(CommonErrorCode.FORBIDDEN,
                        "only tenant administrators can transfer ownership");
            }
            app.setOwnerUserId(requireUser(dto.getOwnerUserId()));
        }
        if (dto.getSortOrder() != null) {
            app.setSortOrder(normalizeSort(dto.getSortOrder()));
        }
        app.setRemark(trimToNull(dto.getRemark()));
        if (dto.getConfig() != null) {
            app.setConfig(normalizeConfig(dto.getConfig()));
        }
        validateSceneReference(app.getId(), app.getConfig());
        applicationMapper.updateById(app);
    }

    @Override
    @Transactional
    public void changeStatus(Long id, String status) {
        BizApplication app = requireWritable(id);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application is immutable");
        }
        String normalized = normalizeStatus(status);
        if (STATUS_ACTIVE.equals(normalized)
                && APP_TYPE_EXTERNAL.equals(app.getAppType())
                && !StringUtils.hasText(app.getEntryUrl())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "entryUrl is required before enabling an external app");
        }
        app.setStatus(normalized);
        applicationMapper.updateById(app);
    }

    @Override
    @Transactional
    public void delete(Long id) {
        if (!AuthContext.isSuperAdmin()) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "only a platform administrator can delete an application");
        }
        BizApplication app = requireById(id);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application cannot be deleted");
        }
        if (hasActiveRun(new LambdaQueryWrapper<BizApplicationRun>()
                .eq(BizApplicationRun::getApplicationId, id))) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "application has active runs");
        }
        sceneMapper.delete(new LambdaQueryWrapper<BizApplicationScene>()
                .eq(BizApplicationScene::getApplicationId, id));
        memberMapper.delete(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, id));
        applicationMapper.deleteById(id);
    }

    @Override
    public List<ApplicationMemberVO> members(Long applicationId) {
        requireReadable(applicationId);
        List<BizApplicationMember> rows = memberMapper.selectList(
                new LambdaQueryWrapper<BizApplicationMember>()
                        .eq(BizApplicationMember::getApplicationId, applicationId)
                        .orderByAsc(BizApplicationMember::getId));
        KeyedList<Long, UserIdentityVO> identities = identities(
                rows.stream().map(BizApplicationMember::getUserId).toList());
        return rows.stream().map(row -> {
            ApplicationMemberVO vo = new ApplicationMemberVO();
            vo.setId(row.getId());
            vo.setApplicationId(row.getApplicationId());
            vo.setUserId(row.getUserId());
            vo.setMemberRole(row.getMemberRole());
            vo.setCreatedAt(row.getCreatedAt());
            UserIdentityVO identity = identities.get(row.getUserId());
            if (identity != null) {
                vo.setDisplayName(StringUtils.hasText(identity.getDisplayName())
                        ? identity.getDisplayName() : identity.getUsername());
                vo.setUsername(identity.getUsername());
            }
            return vo;
        }).toList();
    }

    @Override
    @Transactional
    public void addMember(Long applicationId, Long userId, String memberRole) {
        BizApplication app = requireWritable(applicationId);
        Long memberId = requireUser(userId);
        if (memberMapper.selectCount(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, applicationId)
                .eq(BizApplicationMember::getUserId, memberId)) > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "user is already a member");
        }
        BizApplicationMember member = new BizApplicationMember();
        member.setApplicationId(applicationId);
        member.setUserId(memberId);
        member.setMemberRole(normalizeMemberRole(memberRole));
        member.setTenantId(app.getTenantId() == null ? currentTenant() : app.getTenantId());
        memberMapper.insert(member);
    }

    @Override
    @Transactional
    public void updateMemberRole(Long applicationId, Long userId,
                                 ApplicationMemberRoleDTO dto) {
        requireWritable(applicationId);
        BizApplicationMember member = requireMember(applicationId, userId);
        member.setMemberRole(normalizeMemberRole(
                dto == null ? null : dto.getMemberRole()));
        memberMapper.updateById(member);
    }

    @Override
    @Transactional
    public void removeMember(Long applicationId, Long userId) {
        requireWritable(applicationId);
        memberMapper.delete(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, applicationId)
                .eq(BizApplicationMember::getUserId, userId));
    }

    @Override
    public List<ApplicationSceneVO> scenes(Long applicationId, boolean includeDisabled) {
        requireReadable(applicationId);
        return sceneMapper.selectList(new LambdaQueryWrapper<BizApplicationScene>()
                        .eq(BizApplicationScene::getApplicationId, applicationId)
                        .eq(!includeDisabled, BizApplicationScene::getStatus, STATUS_ACTIVE)
                        .orderByAsc(BizApplicationScene::getSortOrder)
                        .orderByAsc(BizApplicationScene::getId))
                .stream().map(this::toSceneVO).toList();
    }

    @Override
    @Transactional
    public Long createScene(Long applicationId, CreateApplicationSceneDTO dto) {
        BizApplication app = requireWritable(applicationId);
        if (dto == null || !StringUtils.hasText(dto.getSceneKey())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "sceneKey is required");
        }
        String sceneKey = dto.getSceneKey().trim();
        if (!SCENE_KEY.matcher(sceneKey).matches()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "sceneKey must match ^[a-z][a-z0-9-]{0,63}$");
        }
        if (sceneMapper.selectCount(new LambdaQueryWrapper<BizApplicationScene>()
                .eq(BizApplicationScene::getApplicationId, applicationId)
                .eq(BizApplicationScene::getSceneKey, sceneKey)) > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "scene key already exists");
        }
        String status = normalizeStatus(dto.getStatus());
        String type = dto.getSceneType().trim().toUpperCase(Locale.ROOT);
        String config = stripChatInstance(dto.getConfig());
        validateSceneOrThrow(app, null, type, config, status);
        BizApplicationScene scene = new BizApplicationScene();
        scene.setApplicationId(applicationId);
        scene.setTenantId(app.getTenantId() == null ? currentTenant() : app.getTenantId());
        scene.setSceneKey(sceneKey);
        scene.setName(StringUtils.hasText(dto.getName()) ? dto.getName().trim() : sceneKey);
        scene.setNameKey(trimToNull(dto.getNameKey()));
        scene.setDescription(dto.getDescription());
        scene.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        scene.setDefaultLocale(app.getDefaultLocale());
        scene.setSceneType(type);
        scene.setConfig(normalizeConfig(config));
        scene.setSortOrder(normalizeSort(dto.getSortOrder()));
        scene.setStatus(status);
        scene.setRemark(trimToNull(dto.getRemark()));
        sceneMapper.insert(scene);
        if (SceneConfigValidator.TYPE_CHAT.equals(type)) {
            applicationInstanceService.resolve(applicationId, scene.getId());
        }
        return scene.getId();
    }

    @Override
    @Transactional
    public void updateScene(Long sceneId, CreateApplicationSceneDTO dto) {
        BizApplicationScene scene = requireScene(sceneId);
        BizApplication app = requireWritable(scene.getApplicationId());
        if (dto == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "scene payload is required");
        }
        if (StringUtils.hasText(dto.getSceneKey())
                && !scene.getSceneKey().equals(dto.getSceneKey().trim())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "sceneKey is immutable");
        }
        String status = normalizeStatus(dto.getStatus() == null ? scene.getStatus() : dto.getStatus());
        String type = StringUtils.hasText(dto.getSceneType())
                ? dto.getSceneType().trim().toUpperCase(Locale.ROOT) : scene.getSceneType();
        String config = stripChatInstance(dto.getConfig() == null ? scene.getConfig() : dto.getConfig());
        validateSceneOrThrow(app, sceneId, type, config, status);
        scene.setName(StringUtils.hasText(dto.getName()) ? dto.getName().trim() : scene.getName());
        scene.setNameKey(trimToNull(dto.getNameKey()));
        scene.setDescription(dto.getDescription());
        scene.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        scene.setSceneType(type);
        scene.setConfig(normalizeConfig(config));
        scene.setSortOrder(dto.getSortOrder() == null
                ? scene.getSortOrder() : normalizeSort(dto.getSortOrder()));
        scene.setStatus(status);
        scene.setRemark(trimToNull(dto.getRemark()));
        sceneMapper.updateById(scene);
        if (SceneConfigValidator.TYPE_CHAT.equals(type)) {
            applicationInstanceService.resolve(app.getId(), sceneId);
        }
    }

    @Override
    @Transactional
    public void changeSceneStatus(Long sceneId, String status) {
        BizApplicationScene scene = requireScene(sceneId);
        BizApplication app = requireWritable(scene.getApplicationId());
        String normalized = normalizeStatus(status);
        validateSceneOrThrow(app, sceneId, scene.getSceneType(), scene.getConfig(), normalized);
        scene.setStatus(normalized);
        sceneMapper.updateById(scene);
    }

    @Override
    @Transactional
    public void deleteScene(Long sceneId) {
        BizApplicationScene scene = requireScene(sceneId);
        requireWritable(scene.getApplicationId());
        if (hasActiveRun(new LambdaQueryWrapper<BizApplicationRun>()
                .eq(BizApplicationRun::getSceneId, sceneId))) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "scene has active runs");
        }
        sceneMapper.deleteById(sceneId);
    }

    @Override
    public ApplicationSceneValidationVO validateScene(Long applicationId, Long sceneId,
                                                      ApplicationSceneValidateDTO dto) {
        BizApplicationScene scene = sceneId == null ? null : requireScene(sceneId);
        BizApplication app = applicationId == null
                ? requireReadable(scene.getApplicationId())
                : requireReadable(applicationId);
        String type = dto != null && StringUtils.hasText(dto.getSceneType())
                ? dto.getSceneType() : scene == null ? null : scene.getSceneType();
        String config = dto != null && dto.getConfig() != null
                ? dto.getConfig() : scene == null ? null : scene.getConfig();
        return sceneConfigValidator.validate(app, sceneId, type, config);
    }

    private void validateSceneOrThrow(BizApplication app, Long sceneId, String type,
                                      String config, String status) {
        if (!STATUS_ACTIVE.equals(status)) {
            return;
        }
        ApplicationSceneValidationVO validation =
                sceneConfigValidator.validate(app, sceneId, type, config);
        if (!validation.isValid()) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    String.join("; ", validation.getErrors()));
        }
    }

    private LambdaQueryWrapper<BizApplication> manageWrapper() {
        Long tenantId = currentTenant();
        Long userId = currentUser();
        LambdaQueryWrapper<BizApplication> wrapper = new LambdaQueryWrapper<>();
        if (!AuthContext.isSuperAdmin()) {
            java.util.Set<Long> allowedTenantIds = allowedTenantIds(tenantId);
            wrapper.in(BizApplication::getTenantId, allowedTenantIds);
            if (!canManageTenant()) {
                wrapper.and(w -> w.eq(BizApplication::getOwnerUserId, userId)
                        .or().inSql(BizApplication::getId,
                                "select application_id from biz_application_member"
                                        + " where delete_flag = false and user_id = " + userId));
            }
        }
        return wrapper;
    }

    private BizApplication requireReadable(Long id) {
        BizApplication app = requireById(id);
        if (AuthContext.isSuperAdmin()) {
            return app;
        }
        Long tenantId = currentTenant();
        boolean allowedTenant = allowedTenantIds(tenantId).contains(app.getTenantId());
        if (!allowedTenant) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
        }
        if (VISIBILITY_TENANT.equals(app.getVisibility())) {
            return app;
        }
        if (canManageTenant() && canManageApplicationScope(app)) {
            return app;
        }
        Long userId = currentUser();
        if (userId.equals(app.getOwnerUserId()) || isMember(app.getId(), userId)) {
            return app;
        }
        throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
    }

    private BizApplication requireWritable(Long id) {
        BizApplication app = requireReadable(id);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application is immutable");
        }
        if (AuthContext.isSuperAdmin()) {
            return app;
        }
        Long tenantId = currentTenant();
        if (Long.valueOf(0L).equals(app.getTenantId())
                || !allowedTenantIds(tenantId).contains(app.getTenantId())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "application is outside your tenant");
        }
        if (canManageTenant() && canManageApplicationScope(app)) {
            return app;
        }
        if (currentUser().equals(app.getOwnerUserId())) {
            return app;
        }
        throw new BizException(CommonErrorCode.FORBIDDEN, "only the owner or a tenant administrator can modify it");
    }

    private java.util.Set<Long> allowedTenantIds(Long tenantId) {
        java.util.LinkedHashSet<Long> ids = new java.util.LinkedHashSet<>();
        ids.add(0L);
        if (tenantId != null) {
            ids.add(tenantId);
        }
        ids.addAll(ResourceScopeContext.inheritedOwnerIds());
        return ids;
    }

    private boolean canManageApplicationScope(BizApplication app) {
        String scope = ResourceScope.normalize(app.getOwnerScope());
        if (!ResourceScope.isShared(scope)) {
            return true;
        }
        TenantScope current = TenantScopeHolder.currentOrFallback();
        if (current == null || current.tenantKind() == null) {
            return true;
        }
        String kind = TenantKind.normalize(current.tenantKind());
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            return TenantKind.ENTERPRISE.equals(kind)
                    && java.util.Objects.equals(current.enterpriseId(), app.getTenantId());
        }
        if (ResourceScope.ORGANIZATION.equals(scope)) {
            return TenantKind.ORGANIZATION.equals(kind)
                    && java.util.Objects.equals(current.currentTenantId(), app.getTenantId());
        }
        if (ResourceScope.PLATFORM.equals(scope)) {
            return TenantKind.PLATFORM.equals(kind);
        }
        return true;
    }

    private BizApplication requireById(Long id) {
        BizApplication app = id == null ? null : applicationMapper.selectById(id);
        if (app == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
        }
        return app;
    }

    private BizApplicationScene requireScene(Long sceneId) {
        BizApplicationScene scene = sceneId == null ? null : sceneMapper.selectById(sceneId);
        if (scene == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "scene not found");
        }
        return scene;
    }

    private BizApplicationMember requireMember(Long applicationId, Long userId) {
        BizApplicationMember member = memberMapper.selectOne(
                new LambdaQueryWrapper<BizApplicationMember>()
                        .eq(BizApplicationMember::getApplicationId, applicationId)
                        .eq(BizApplicationMember::getUserId, userId));
        if (member == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application member not found");
        }
        return member;
    }

    private boolean isMember(Long applicationId, Long userId) {
        return memberMapper.selectCount(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, applicationId)
                .eq(BizApplicationMember::getUserId, userId)) > 0;
    }

    private boolean hasActiveRun(LambdaQueryWrapper<BizApplicationRun> wrapper) {
        wrapper.in(BizApplicationRun::getStatus, ACTIVE_RUN_STATUSES);
        return runMapper.selectCount(wrapper) > 0;
    }

    private Long resolveOwner(Long requestedOwner, Long currentUserId) {
        if (requestedOwner == null || requestedOwner.equals(currentUserId)) {
            return currentUserId;
        }
        if (!canManageTenant()) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "only tenant administrators can assign an owner");
        }
        return requireUser(requestedOwner);
    }

    private Long requireUser(Long userId) {
        if (userId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "userId is required");
        }
        if (!identities(List.of(userId)).containsKey(userId)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "user not found: " + userId);
        }
        return userId;
    }

    private KeyedList<Long, UserIdentityVO> identities(List<Long> userIds) {
        List<Long> distinct = userIds.stream().filter(id -> id != null).distinct().toList();
        if (distinct.isEmpty()) {
            return KeyedList.empty();
        }
        KeyedList<Long, UserIdentityVO> source = userSpi.identityMap(distinct);
        return source == null ? KeyedList.empty() : source;
    }

    private ApplicationTexts resolveApplicationTexts(List<BizApplication> apps) {
        List<String> keys = apps.stream()
                .flatMap(app -> java.util.stream.Stream.of(
                        app.getNameKey(), app.getDescriptionKey()))
                .filter(StringUtils::hasText)
                .distinct()
                .toList();
        if (keys.isEmpty()) {
            return ApplicationTexts.empty();
        }
        String locale = LocaleContext.get();
        Long tenantId = currentTenant();
        List<SysI18nText> rows = i18nTextMapper.selectList(
                new LambdaQueryWrapper<SysI18nText>()
                        .in(SysI18nText::getMessageKey, keys)
                        .in(SysI18nText::getLocale, locale, "zh-CN")
                        .in(SysI18nText::getTenantId, 0L, tenantId)
                        .eq(SysI18nText::getStatus, STATUS_ACTIVE)
                        .orderByAsc(SysI18nText::getTenantId));
        return new ApplicationTexts(rows, locale);
    }

    private ApplicationVO toVO(BizApplication app, ApplicationTexts texts) {
        ApplicationVO vo = new ApplicationVO();
        vo.setId(app.getId());
        vo.setAppKey(app.getAppKey());
        vo.setName(StringUtils.hasText(app.getName())
                ? app.getName() : texts.find(app.getNameKey()));
        vo.setNameKey(app.getNameKey());
        vo.setDescription(StringUtils.hasText(app.getDescription())
                ? app.getDescription() : texts.find(app.getDescriptionKey()));
        vo.setDescriptionKey(app.getDescriptionKey());
        vo.setDefaultLocale(app.getDefaultLocale());
        vo.setIcon(app.getIcon());
        vo.setAppType(app.getAppType());
        vo.setEntryMode(app.getEntryMode());
        vo.setEntryKey(app.getEntryKey());
        vo.setEntryUrl(app.getEntryUrl());
        vo.setActiveRule(app.getActiveRule());
        vo.setAppVersion(app.getAppVersion());
        vo.setCompatibleAs(app.getCompatibleAs());
        vo.setAllowedOrigins(app.getAllowedOrigins());
        vo.setHealthUrl(app.getHealthUrl());
        vo.setVisibility(app.getVisibility());
        vo.setOwnerScope(app.getOwnerScope());
        vo.setOwnerUserId(app.getOwnerUserId());
        UserIdentityVO owner = userSpi.identity(app.getOwnerUserId());
        if (owner != null) {
            vo.setOwnerName(StringUtils.hasText(owner.getDisplayName())
                    ? owner.getDisplayName() : owner.getUsername());
        }
        vo.setSortOrder(app.getSortOrder());
        vo.setStatus(app.getStatus());
        vo.setRemark(app.getRemark());
        vo.setConfig(app.getConfig());
        vo.setSceneCount(sceneMapper.selectCount(new LambdaQueryWrapper<BizApplicationScene>()
                .eq(BizApplicationScene::getApplicationId, app.getId())));
        vo.setMemberCount(memberMapper.selectCount(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, app.getId())));
        vo.setCreatedAt(app.getCreatedAt());
        vo.setUpdatedAt(app.getUpdatedAt());
        return vo;
    }

    private ApplicationSceneVO toSceneVO(BizApplicationScene scene) {
        ApplicationSceneVO vo = new ApplicationSceneVO();
        vo.setId(scene.getId());
        vo.setApplicationId(scene.getApplicationId());
        vo.setSceneKey(scene.getSceneKey());
        vo.setName(StringUtils.hasText(scene.getName()) ? scene.getName() : scene.getNameKey());
        vo.setNameKey(scene.getNameKey());
        vo.setDescription(StringUtils.hasText(scene.getDescription())
                ? scene.getDescription() : scene.getDescriptionKey());
        vo.setDescriptionKey(scene.getDescriptionKey());
        vo.setTenantId(scene.getTenantId());
        vo.setSceneType(scene.getSceneType());
        vo.setConfig(scene.getConfig());
        vo.setSortOrder(scene.getSortOrder());
        vo.setStatus(scene.getStatus());
        vo.setRemark(scene.getRemark());
        vo.setCreatedAt(scene.getCreatedAt());
        vo.setUpdatedAt(scene.getUpdatedAt());
        return vo;
    }

    private boolean canManageTenant() {
        return AuthContext.isSuperAdmin()
                || AuthContext.hasPermission(PermissionCodes.APPLICATION_TENANT_MANAGE);
    }

    private Long currentTenant() {
        Long tenantId = TenantContext.get();
        return tenantId == null ? 0L : tenantId;
    }

    private Long currentUser() {
        Long userId = AuthContext.getUserId();
        if (userId == null) {
            throw new BizException(CommonErrorCode.UNAUTHORIZED);
        }
        return userId;
    }

    private static String normalizeAppType(String raw) {
        String type = StringUtils.hasText(raw) ? raw.trim().toUpperCase(Locale.ROOT) : "CUSTOM";
        if (!Set.of("CUSTOM", APP_TYPE_EXTERNAL).contains(type)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "unsupported application type");
        }
        return type;
    }

    private static String normalizeStatus(String raw) {
        String status = StringUtils.hasText(raw) ? raw.trim().toUpperCase(Locale.ROOT) : STATUS_ACTIVE;
        if (!STATUSES.contains(status)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "unsupported status: " + raw);
        }
        return status;
    }

    private static String resolveOwnerScope(String requested, String visibility, boolean tenantAdmin) {
        if (!VISIBILITY_TENANT.equals(visibility)) {
            return ResourceScope.USER;
        }
        if (!tenantAdmin) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "only tenant administrators can create shared applications");
        }
        String raw = StringUtils.hasText(requested) ? requested.trim() : ResourceScope.LEGACY_TENANT;
        String resolved = ResourceScope.resolveRequested(raw, ResourceScopeContext.currentTenantKind());
        if (ResourceScope.USER.equals(resolved)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "shared applications require a shared owner scope");
        }
        return resolved;
    }

    private static String normalizeVisibility(String raw, boolean tenantAdmin) {
        String visibility = StringUtils.hasText(raw)
                ? raw.trim().toUpperCase(Locale.ROOT)
                : (tenantAdmin ? VISIBILITY_TENANT : VISIBILITY_PRIVATE);
        if (!VISIBILITIES.contains(visibility)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "unsupported visibility: " + raw);
        }
        if (VISIBILITY_TENANT.equals(visibility) && !tenantAdmin) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "only tenant administrators can create tenant-visible applications");
        }
        return visibility;
    }

    private static Integer normalizeSort(Integer sortOrder) {
        return sortOrder == null ? 100 : sortOrder;
    }

    /** Scene instance binding moved to biz_application_instance; ignore the legacy config key. */
    private static String stripChatInstance(String config) {
        if (!StringUtils.hasText(config)) {
            return null;
        }
        try {
            JsonNode parsed = JsonUtils.getMapper().readTree(config);
            if (!(parsed instanceof ObjectNode root)) {
                return config.trim();
            }
            JsonNode chat = root.get("chat");
            if (chat instanceof ObjectNode chatNode) {
                chatNode.remove("agentInstanceId");
                if (chatNode.isEmpty()) {
                    root.remove("chat");
                }
            }
            return root.isEmpty()
                    ? null : JsonUtils.getMapper().writeValueAsString(root);
        } catch (Exception e) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "config is not valid JSON");
        }
    }

    private static String normalizeConfig(String config) {
        if (!StringUtils.hasText(config)) {
            return null;
        }
        try {
            JsonUtils.getMapper().readTree(config);
            return config.trim();
        } catch (Exception e) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "config is not valid JSON");
        }
    }

    /**
     * The default scene is stored in {@code config.sceneId}. Reject ids that do
     * not belong to this application so a stale/foreign scene cannot be bound.
     */
    private void validateSceneReference(Long applicationId, String config) {
        if (!StringUtils.hasText(config)) {
            return;
        }
        long sceneId;
        try {
            JsonNode root = JsonUtils.getMapper().readTree(config);
            sceneId = root.path("sceneId").asLong(0);
        } catch (Exception e) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "config is not valid JSON");
        }
        if (sceneId <= 0) {
            return;
        }
        if (applicationId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "save the application before selecting a scene");
        }
        BizApplicationScene scene = sceneMapper.selectById(sceneId);
        if (scene == null
                || !applicationId.equals(scene.getApplicationId())
                || !STATUS_ACTIVE.equals(scene.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "sceneId must reference an active scene of this application");
        }
    }

    private static String requiredName(String name) {
        if (!StringUtils.hasText(name)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "name is required");
        }
        return name.trim();
    }

    private static String trim(String value) {
        return value == null ? "" : value.trim();
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private static String defaultIfBlank(String value, String fallback) {
        return StringUtils.hasText(value) ? value.trim() : fallback;
    }

    /** Validates member roles against the shared enum so the UI can load them. */
    private static String normalizeMemberRole(String memberRole) {
        String value = defaultIfBlank(memberRole, DEFAULT_MEMBER_ROLE)
                .toUpperCase(Locale.ROOT);
        if (!ApplicationMemberRole.ALL.contains(value)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "unsupported member role: " + memberRole);
        }
        return value;
    }

}
