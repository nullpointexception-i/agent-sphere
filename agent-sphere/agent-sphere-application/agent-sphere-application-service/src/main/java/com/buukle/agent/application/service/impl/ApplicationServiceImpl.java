package com.buukle.agent.application.service.impl;

import com.buukle.agent.common.value.KeyedList;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationMember;
import com.buukle.agent.application.domain.BizApplicationScene;
import com.buukle.agent.application.domain.SysI18nText;
import com.buukle.agent.application.dtvo.ApplicationMemberVO;
import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.dtvo.AddApplicationMemberDTO;
import com.buukle.agent.application.dtvo.CreateApplicationDTO;
import com.buukle.agent.application.dtvo.CreateApplicationSceneDTO;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.application.repository.SysI18nTextMapper;
import com.buukle.agent.application.dtvo.enums.ApplicationMemberRole;
import com.buukle.agent.application.service.ApplicationService;
import com.buukle.agent.application.service.support.ApplicationAccessPolicy;
import com.buukle.agent.application.service.support.ApplicationSigningCache;
import com.buukle.agent.application.service.support.ExternalAppRules;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.LocaleContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.util.PageResult;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.util.json.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ApplicationServiceImpl implements ApplicationService {

    private static final String APP_TYPE_SYSTEM = "SYSTEM";
    private static final String APP_TYPE_CUSTOM = "CUSTOM";
    private static final String APP_TYPE_EXTERNAL = "EXTERNAL";
    private static final String ENTRY_MODE_MICRO = "MICRO";
    private static final String ENTRY_MODE_IFRAME = "IFRAME";
    private static final String ENTRY_MODE_NEW_TAB = "NEW_TAB";
    private static final Set<String> CREATABLE_APP_TYPES =
            Set.of(APP_TYPE_CUSTOM, APP_TYPE_EXTERNAL);
    private static final String STATUS_ACTIVE = ApplicationAccessPolicy.STATUS_ACTIVE;
    private static final String STATUS_DISABLED = ApplicationAccessPolicy.STATUS_DISABLED;
    private static final String DEFAULT_LOCALE = "zh-CN";
    private static final String DEFAULT_MEMBER_ROLE = ApplicationMemberRole.MEMBER.name();
    private static final String MEMBER_SUBQUERY =
            "select application_id from biz_application_member"
                    + " where delete_flag = false and user_id = ";
    private static final String CFG_WELCOME_KEY = "welcomeKey";
    private static final String CFG_SUGGESTION_KEYS = "suggestionKeys";
    private static final String CFG_CONTEXT_SCOPES = "contextScopes";

    private final BizApplicationMapper applicationMapper;
    private final ApplicationSigningCache signingCache;
    private final BizApplicationSceneMapper sceneMapper;
    private final BizApplicationMemberMapper memberMapper;
    private final SysI18nTextMapper i18nTextMapper;
    private final UserSpi userSpi;

    @Override
    public PageResult<ApplicationVO> page(String keyword, int page, int pageSize) {
        Long userId = currentUser();
        LambdaQueryWrapper<BizApplication> wrapper = visibleWrapper(userId);
        if (StringUtils.hasText(keyword)) {
            wrapper.and(w -> w.like(BizApplication::getName, keyword)
                    .or().like(BizApplication::getAppKey, keyword)
                    .or().like(BizApplication::getDescription, keyword));
        }
        wrapper.orderByAsc(BizApplication::getSortOrder).orderByAsc(BizApplication::getId);
        Page<BizApplication> result = applicationMapper.selectPage(Page.of(page, pageSize), wrapper);
        ApplicationTexts texts = resolveApplicationTexts(result.getRecords());
        List<ApplicationVO> records = result.getRecords().stream()
                .map(app -> toVO(app, texts)).toList();
        return PageResult.of(records, result.getTotal(), page, pageSize);
    }

    @Override
    public ApplicationVO detail(Long id) {
        BizApplication app = requireVisible(id);
        return toVO(app, resolveApplicationTexts(List.of(app)));
    }

    @Override
    public ApplicationVO detailSystem(Long id) {
        BizApplication app = applicationMapper.selectById(id);
        if (app == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
        }
        return toVO(app, resolveApplicationTexts(List.of(app)));
    }

    @Override
    @Transactional
    public Long create(CreateApplicationDTO dto) {
        String username = ApplicationAccessPolicy.currentUsername();
        Long tenantId = ApplicationAccessPolicy.currentTenantId();
        Long userId = currentUser();
        String requestedScope = ApplicationAccessPolicy.normalizeRequestedScope(dto.getOwnerScope());
        if (!ResourceScope.USER.equals(requestedScope)) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "shared applications must be created from the management endpoint");
        }
        String appKey = dto.getAppKey().trim();
        if (appKey.startsWith("system-")) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "system- prefix is reserved");
        }
        Long existing = applicationMapper.selectCount(new LambdaQueryWrapper<BizApplication>()
                .eq(BizApplication::getAppKey, appKey));
        if (existing > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "application key already exists");
        }
        BizApplication app = new BizApplication();
        String appType = normalizeAppType(dto.getAppType());
        boolean external = APP_TYPE_EXTERNAL.equals(appType);
        if (external && !StringUtils.hasText(dto.getEntryUrl())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "entryUrl is required for external apps");
        }
        app.setAppKey(appKey);
        app.setName(dto.getName().trim());
        app.setNameKey(trimToNull(dto.getNameKey()));
        app.setDescription(dto.getDescription());
        app.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        app.setIcon(dto.getIcon());
        app.setDefaultLocale(DEFAULT_LOCALE);
        app.setAppType(appType);
        app.setEntryMode(resolveEntryMode(dto.getEntryMode(), external));
        app.setEntryKey(dto.getEntryKey());
        app.setEntryUrl(trimToNull(dto.getEntryUrl()));
        app.setActiveRule(external
                ? ExternalAppRules.normalizeActiveRule(dto.getActiveRule(), appKey)
                : trimToNull(dto.getActiveRule()));
        app.setAppVersion(trimToNull(dto.getAppVersion()));
        app.setCompatibleAs(trimToNull(dto.getCompatibleAs()));
        app.setAllowedOrigins(trimToNull(dto.getAllowedOrigins()));
        app.setHealthUrl(trimToNull(dto.getHealthUrl()));
        app.setOwnerScope(ResourceScope.USER);
        app.setOwnerUserId(userId);
        app.setCreatedBy(username);
        app.setSortOrder(dto.getSortOrder() == null ? 100 : dto.getSortOrder());
        app.setStatus(STATUS_ACTIVE);
        app.setRemark(trimToNull(dto.getRemark()));
        app.setConfig(trimToNull(dto.getConfig()));
        app.setTenantId(tenantId);
        applicationMapper.insert(app);
        return app.getId();
    }

    @Override
    @Transactional
    public void update(Long id, CreateApplicationDTO dto) {
        BizApplication app = requireOwned(id);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application is immutable");
        }
        app.setName(dto.getName().trim());
        app.setNameKey(trimToNull(dto.getNameKey()));
        app.setDescription(dto.getDescription());
        app.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        app.setIcon(dto.getIcon());
        boolean external = APP_TYPE_EXTERNAL.equals(app.getAppType());
        app.setEntryMode(StringUtils.hasText(dto.getEntryMode())
                ? resolveEntryMode(dto.getEntryMode(), external)
                : app.getEntryMode());
        app.setEntryKey(dto.getEntryKey());
        if (external) {
            if (StringUtils.hasText(dto.getEntryUrl())) {
                app.setEntryUrl(dto.getEntryUrl().trim());
            }
            if (StringUtils.hasText(dto.getActiveRule())) {
                app.setActiveRule(ExternalAppRules.normalizeActiveRule(
                        dto.getActiveRule(), app.getAppKey()));
            } else if (!StringUtils.hasText(app.getActiveRule())) {
                app.setActiveRule(ExternalAppRules.normalizeActiveRule(
                        null, app.getAppKey()));
            }
            if (dto.getAppVersion() != null) {
                app.setAppVersion(trimToNull(dto.getAppVersion()));
            }
            if (dto.getCompatibleAs() != null) {
                app.setCompatibleAs(trimToNull(dto.getCompatibleAs()));
            }
            if (dto.getAllowedOrigins() != null) {
                app.setAllowedOrigins(trimToNull(dto.getAllowedOrigins()));
            }
            if (dto.getHealthUrl() != null) {
                app.setHealthUrl(trimToNull(dto.getHealthUrl()));
            }
        }
        if (StringUtils.hasText(dto.getOwnerScope())
                && !ResourceScope.USER.equals(
                ApplicationAccessPolicy.normalizeRequestedScope(dto.getOwnerScope()))) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "ownerScope cannot be changed for a personal application");
        }
        if (dto.getSortOrder() != null) {
            app.setSortOrder(dto.getSortOrder());
        }
        if (dto.getRemark() != null) {
            app.setRemark(trimToNull(dto.getRemark()));
        }
        if (dto.getConfig() != null) {
            app.setConfig(trimToNull(dto.getConfig()));
        }
        applicationMapper.updateById(app);
    }

    @Override
    @Transactional
    public void disable(Long id) {
        BizApplication app = requireOwned(id);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application cannot be disabled");
        }
        app.setStatus(STATUS_DISABLED);
        applicationMapper.updateById(app);
        if (APP_TYPE_EXTERNAL.equals(app.getAppType())) {
            signingCache.invalidateOnCommit();
        }
    }

    @Override
    public List<ApplicationSceneVO> scenes(Long applicationId) {
        requireVisible(applicationId);
        List<BizApplicationScene> rows = sceneMapper.selectList(
                new LambdaQueryWrapper<BizApplicationScene>()
                        .eq(BizApplicationScene::getApplicationId, applicationId)
                        .eq(BizApplicationScene::getStatus, STATUS_ACTIVE)
                        .orderByAsc(BizApplicationScene::getSortOrder));
        List<String> keys = rows.stream()
                .flatMap(scene -> sceneTextKeys(scene).stream())
                .distinct()
                .toList();
        ApplicationTexts texts = resolveKeys(keys);
        return rows.stream().map(scene -> toSceneVO(scene, texts)).toList();
    }

    @Override
    public ApplicationSceneVO scene(Long sceneId) {
        BizApplicationScene scene = sceneMapper.selectById(sceneId);
        if (scene == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "scene not found");
        }
        requireVisible(scene.getApplicationId());
        return toSceneVO(scene, resolveKeys(sceneTextKeys(scene)));
    }

    @Override
    public ApplicationSceneVO sceneSystem(Long sceneId) {
        BizApplicationScene scene = sceneMapper.selectById(sceneId);
        if (scene == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "scene not found");
        }
        return toSceneVO(scene, resolveKeys(sceneTextKeys(scene)));
    }

    @Override
    @Transactional
    public Long createScene(Long applicationId, CreateApplicationSceneDTO dto) {
        BizApplication app = requireOwned(applicationId);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application is immutable");
        }
        Long existing = sceneMapper.selectCount(new LambdaQueryWrapper<BizApplicationScene>()
                .eq(BizApplicationScene::getApplicationId, applicationId)
                .eq(BizApplicationScene::getSceneKey, dto.getSceneKey().trim()));
        if (existing > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "scene key already exists");
        }
        BizApplicationScene scene = new BizApplicationScene();
        scene.setApplicationId(applicationId);
        scene.setSceneKey(dto.getSceneKey().trim());
        scene.setName(dto.getName());
        scene.setNameKey(trimToNull(dto.getNameKey()));
        scene.setDescription(dto.getDescription());
        scene.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        scene.setDefaultLocale(app.getDefaultLocale());
        scene.setSceneType(dto.getSceneType());
        scene.setConfig(trimToNull(dto.getConfig()));
        scene.setSortOrder(dto.getSortOrder() == null ? 100 : dto.getSortOrder());
        scene.setStatus(StringUtils.hasText(dto.getStatus()) ? dto.getStatus().trim().toUpperCase() : STATUS_ACTIVE);
        scene.setRemark(trimToNull(dto.getRemark()));
        scene.setTenantId(app.getTenantId());
        sceneMapper.insert(scene);
        return scene.getId();
    }

    @Override
    @Transactional
    public void updateScene(Long sceneId, CreateApplicationSceneDTO dto) {
        BizApplicationScene scene = sceneMapper.selectById(sceneId);
        if (scene == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "scene not found");
        }
        BizApplication app = requireOwned(scene.getApplicationId());
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application is immutable");
        }
        scene.setName(dto.getName());
        scene.setNameKey(trimToNull(dto.getNameKey()));
        scene.setDescription(dto.getDescription());
        scene.setDescriptionKey(trimToNull(dto.getDescriptionKey()));
        scene.setSceneType(dto.getSceneType());
        scene.setConfig(trimToNull(dto.getConfig()));
        scene.setSortOrder(dto.getSortOrder() == null ? scene.getSortOrder() : dto.getSortOrder());
        if (StringUtils.hasText(dto.getStatus())) {
            scene.setStatus(dto.getStatus().trim().toUpperCase());
        }
        scene.setRemark(trimToNull(dto.getRemark()));
        sceneMapper.updateById(scene);
    }

    @Override
    public void assertSceneVisible(Long sceneId) {
        BizApplicationScene scene = sceneMapper.selectById(sceneId);
        if (scene == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "scene not found");
        }
        requireVisible(scene.getApplicationId());
    }

    @Override
    public List<ApplicationMemberVO> members(Long applicationId) {
        requireVisible(applicationId);
        List<BizApplicationMember> members = memberMapper.selectList(
                new LambdaQueryWrapper<BizApplicationMember>()
                        .eq(BizApplicationMember::getApplicationId, applicationId)
                        .orderByAsc(BizApplicationMember::getId));
        KeyedList<Long, UserIdentityVO> identities = identities(
                members.stream().map(BizApplicationMember::getUserId).toList());
        return members.stream().map(member -> toMemberVO(member, identities)).toList();
    }

    @Override
    @Transactional
    public void addMember(Long applicationId, AddApplicationMemberDTO dto) {
        BizApplication app = requireOwned(applicationId);
        Long existing = memberMapper.selectCount(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, applicationId)
                .eq(BizApplicationMember::getUserId, dto.getUserId()));
        if (existing > 0) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "member already exists");
        }
        BizApplicationMember member = new BizApplicationMember();
        member.setApplicationId(applicationId);
        member.setUserId(dto.getUserId());
        member.setMemberRole(normalizeMemberRole(dto.getMemberRole()));
        member.setTenantId(app.getTenantId());
        memberMapper.insert(member);
    }

    @Override
    @Transactional
    public void removeMember(Long applicationId, Long userId) {
        requireOwned(applicationId);
        BizApplicationMember member = memberMapper.selectOne(new LambdaQueryWrapper<BizApplicationMember>()
                .eq(BizApplicationMember::getApplicationId, applicationId)
                .eq(BizApplicationMember::getUserId, userId));
        if (member != null) {
            memberMapper.deleteById(member.getId());
        }
    }

    private BizApplication requireVisible(Long id) {
        BizApplication app = id == null ? null : applicationMapper.selectById(id);
        if (app == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
        }
        ApplicationAccessPolicy.assertCanRead(app, memberMapper);
        return app;
    }

    private BizApplication requireOwned(Long id) {
        BizApplication app = requireVisible(id);
        if (!ResourceScope.USER.equals(ApplicationAccessPolicy.requireStoredScope(app))) {
            throw new BizException(CommonErrorCode.FORBIDDEN,
                    "shared applications must be managed from the management endpoint");
        }
        ApplicationAccessPolicy.assertPersonalManage(app, memberMapper);
        return app;
    }

    private LambdaQueryWrapper<BizApplication> visibleWrapper(Long userId) {
        TenantScope current = ApplicationAccessPolicy.currentScope();
        Long currentTenantId = current.currentTenantId();
        String username = AuthContext.getUsername();
        Long enterpriseRootId = ApplicationAccessPolicy.enterpriseRootId(current);
        java.util.Set<Long> organizationIds =
                ApplicationAccessPolicy.visibleOrganizationIds(current);
        LambdaQueryWrapper<BizApplication> wrapper = new LambdaQueryWrapper<BizApplication>()
                .eq(BizApplication::getStatus, STATUS_ACTIVE);
        wrapper.and(w -> {
            w.eq(BizApplication::getOwnerScope, ResourceScope.PLATFORM);
            if (enterpriseRootId != null) {
                w.or(x -> x.eq(BizApplication::getOwnerScope, ResourceScope.ENTERPRISE)
                        .eq(BizApplication::getTenantId, enterpriseRootId));
            }
            if (!organizationIds.isEmpty()) {
                w.or(x -> x.eq(BizApplication::getOwnerScope, ResourceScope.ORGANIZATION)
                        .in(BizApplication::getTenantId, organizationIds));
            }
            if (currentTenantId != null && userId != null) {
                w.or(x -> x.eq(BizApplication::getOwnerScope, ResourceScope.USER)
                        .eq(BizApplication::getTenantId, currentTenantId)
                        .and(p -> {
                            p.eq(BizApplication::getOwnerUserId, userId);
                            if (StringUtils.hasText(username)) {
                                p.or(q -> q.isNull(BizApplication::getOwnerUserId)
                                        .eq(BizApplication::getCreatedBy, username));
                            }
                            p.or().inSql(BizApplication::getId,
                                    MEMBER_SUBQUERY + userId
                                            + " and tenant_id = " + currentTenantId);
                        }));
            }
        });
        return wrapper;
    }

    private static String normalizeMemberRole(String memberRole) {
        String value = StringUtils.hasText(memberRole)
                ? memberRole.trim().toUpperCase() : DEFAULT_MEMBER_ROLE;
        if (!ApplicationMemberRole.ALL.contains(value)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "unsupported member role: " + memberRole);
        }
        return value;
    }

    private static String normalizeAppType(String raw) {
        if (!StringUtils.hasText(raw)) {
            return APP_TYPE_CUSTOM;
        }
        String type = raw.trim().toUpperCase();
        if (!CREATABLE_APP_TYPES.contains(type)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "unsupported application type");
        }
        return type;
    }

    private static String resolveEntryMode(String raw, boolean external) {
        if (!external) {
            return StringUtils.hasText(raw) ? raw.trim().toUpperCase() : "WORKBENCH";
        }
        String mode = StringUtils.hasText(raw) ? raw.trim().toUpperCase() : ENTRY_MODE_MICRO;
        return Set.of(ENTRY_MODE_MICRO, ENTRY_MODE_IFRAME, ENTRY_MODE_NEW_TAB).contains(mode)
                ? mode : ENTRY_MODE_MICRO;
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private static String defaultIfBlank(String value, String fallback) {
        return StringUtils.hasText(value) ? value.trim() : fallback;
    }

    private ApplicationVO toVO(BizApplication app, ApplicationTexts texts) {
        ApplicationVO vo = new ApplicationVO();
        vo.setId(app.getId());
        vo.setAppKey(app.getAppKey());
        vo.setName(StringUtils.hasText(app.getName()) ? app.getName() : texts.find(app.getNameKey()));
        vo.setNameKey(app.getNameKey());
        vo.setDescription(StringUtils.hasText(app.getDescription())
                ? app.getDescription()
                : texts.find(app.getDescriptionKey()));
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
        vo.setOwnerScope(app.getOwnerScope());
        vo.setOwnerUserId(app.getOwnerUserId());
        vo.setSortOrder(app.getSortOrder());
        vo.setStatus(app.getStatus());
        vo.setRemark(app.getRemark());
        vo.setConfig(app.getConfig());
        vo.setCreatedAt(app.getCreatedAt());
        vo.setUpdatedAt(app.getUpdatedAt());
        return vo;
    }

    private ApplicationSceneVO toSceneVO(BizApplicationScene scene, ApplicationTexts texts) {
        ApplicationSceneVO vo = new ApplicationSceneVO();
        vo.setId(scene.getId());
        vo.setApplicationId(scene.getApplicationId());
        vo.setSceneKey(scene.getSceneKey());
        vo.setName(scene.getName() != null ? scene.getName() : textFor(texts, scene.getNameKey()));
        vo.setNameKey(scene.getNameKey());
        vo.setDescription(scene.getDescription() != null
                ? scene.getDescription() : textFor(texts, scene.getDescriptionKey()));
        vo.setDescriptionKey(scene.getDescriptionKey());
        vo.setTenantId(scene.getTenantId());
        vo.setSceneType(scene.getSceneType());
        vo.setConfig(scene.getConfig());
        JsonNode config = parseConfig(scene.getConfig());
        if (config != null) {
            String welcomeKey = textValue(config, CFG_WELCOME_KEY);
            vo.setWelcome(welcomeKey == null ? null : texts.find(welcomeKey));
            vo.setSuggestions(resolveSuggestionKeys(config, texts));
            vo.setContextScopes(stringList(config, CFG_CONTEXT_SCOPES));
        }
        vo.setSortOrder(scene.getSortOrder());
        vo.setStatus(scene.getStatus());
        vo.setRemark(scene.getRemark());
        vo.setCreatedAt(scene.getCreatedAt());
        vo.setUpdatedAt(scene.getUpdatedAt());
        return vo;
    }

    /** Resolves an optional i18n key; a blank key yields null. */
    private static String textFor(ApplicationTexts texts, String key) {
        return texts.find(key);
    }

    private List<String> sceneTextKeys(BizApplicationScene scene) {        List<String> keys = new ArrayList<>();
        if (StringUtils.hasText(scene.getNameKey())) {
            keys.add(scene.getNameKey());
        }
        if (StringUtils.hasText(scene.getDescriptionKey())) {
            keys.add(scene.getDescriptionKey());
        }
        JsonNode config = parseConfig(scene.getConfig());
        if (config != null) {
            String welcomeKey = textValue(config, CFG_WELCOME_KEY);
            if (welcomeKey != null && !welcomeKey.isBlank()) {
                keys.add(welcomeKey);
            }
            keys.addAll(stringList(config, CFG_SUGGESTION_KEYS));
        }
        return keys;
    }

    private JsonNode parseConfig(String config) {
        if (!StringUtils.hasText(config)) {
            return null;
        }
        try {
            return JsonUtils.getMapper().readTree(config);
        } catch (Exception e) {
            return null;
        }
    }

    private static String textValue(JsonNode config, String field) {
        return config.hasNonNull(field) ? config.get(field).asText() : null;
    }

    private static List<String> stringList(JsonNode config, String field) {
        JsonNode node = config.get(field);
        if (node == null || !node.isArray()) {
            return List.of();
        }
        List<String> values = new ArrayList<>();
        node.forEach(item -> {
            if (item != null && !item.isNull() && !item.asText().isBlank()) {
                values.add(item.asText());
            }
        });
        return values;
    }

    private static List<String> resolveSuggestionKeys(JsonNode config, ApplicationTexts texts) {
        List<String> suggestions = new ArrayList<>();
        for (String key : stringList(config, CFG_SUGGESTION_KEYS)) {
            String text = texts.find(key);
            if (text != null && !text.isBlank()) {
                suggestions.add(text);
            }
        }
        return suggestions;
    }

    private ApplicationTexts resolveApplicationTexts(List<BizApplication> apps) {
        List<String> keys = apps.stream()
                .flatMap(app -> java.util.stream.Stream.of(app.getNameKey(), app.getDescriptionKey()))
                .filter(StringUtils::hasText)
                .distinct()
                .toList();
        if (keys.isEmpty()) {
            return ApplicationTexts.empty();
        }
        String locale = LocaleContext.get();
        Long tenantId = currentTenant();
        List<SysI18nText> rows = i18nTextMapper.selectList(new LambdaQueryWrapper<SysI18nText>()
                .in(SysI18nText::getMessageKey, keys)
                .in(SysI18nText::getLocale, locale, DEFAULT_LOCALE)
                .in(SysI18nText::getTenantId, 0L, tenantId)
                .eq(SysI18nText::getStatus, STATUS_ACTIVE)
                .orderByAsc(SysI18nText::getTenantId));
        return new ApplicationTexts(rows, locale);
    }

    private ApplicationTexts resolveKeys(Collection<String> candidateKeys) {
        List<String> keys = candidateKeys.stream()
                .filter(StringUtils::hasText)
                .distinct()
                .toList();
        if (keys.isEmpty()) {
            return ApplicationTexts.empty();
        }
        String locale = LocaleContext.get();
        Long tenantId = currentTenant();
        List<SysI18nText> rows = i18nTextMapper.selectList(new LambdaQueryWrapper<SysI18nText>()
                .in(SysI18nText::getMessageKey, keys)
                .in(SysI18nText::getLocale, locale, DEFAULT_LOCALE)
                .in(SysI18nText::getTenantId, 0L, tenantId)
                .eq(SysI18nText::getStatus, STATUS_ACTIVE)
                .orderByAsc(SysI18nText::getTenantId));
        return new ApplicationTexts(rows, locale);
    }

    private ApplicationMemberVO toMemberVO(BizApplicationMember member,
                                            KeyedList<Long, UserIdentityVO> identities) {
        ApplicationMemberVO vo = new ApplicationMemberVO();
        vo.setId(member.getId());
        vo.setApplicationId(member.getApplicationId());
        vo.setUserId(member.getUserId());
        vo.setDisplayName(displayName(member.getUserId(), identities));
        vo.setMemberRole(member.getMemberRole());
        vo.setCreatedAt(member.getCreatedAt());
        return vo;
    }

    private KeyedList<Long, UserIdentityVO> identities(Collection<Long> userIds) {
        List<Long> ids = userIds.stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        return ids.isEmpty() ? KeyedList.empty() : userSpi.identityMap(ids);
    }

    private String displayName(Long userId, KeyedList<Long, UserIdentityVO> identities) {
        if (userId == null) {
            return null;
        }
        UserIdentityVO identity = identities.get(userId);
        if (identity == null) {
            return null;
        }
        if (StringUtils.hasText(identity.getDisplayName())) {
            return identity.getDisplayName();
        }
        if (StringUtils.hasText(identity.getEnglishName())) {
            return identity.getEnglishName();
        }
        return identity.getUsername();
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
}
