package com.buukle.agent.application.service.impl;

import com.buukle.agent.common.value.KeyedList;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationInstance;
import com.buukle.agent.application.domain.BizApplicationScene;
import com.buukle.agent.application.dtvo.ApplicationInstanceCandidateVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceEnsureItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceReferenceVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceRepairItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceTemplateDTO;
import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.repository.BizApplicationInstanceMapper;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.application.service.support.ApplicationAccessPolicy;
import com.buukle.agent.capability.mcp.dtvo.dto.CreateMcpDTO;
import com.buukle.agent.capability.mcp.dtvo.vo.McpVO;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.SharedResourceRef;
import com.buukle.agent.common.resource.SharedResourceResolver;
import com.buukle.agent.instance.dtvo.dto.BatchCreateInstanceCapabilityDTO;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceCapabilityEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.buukle.agent.instance.dtvo.vo.CapabilityVO;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.InstanceCapabilitySpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Maintains the application-layer binding from chat scenes to agent instances. */
@Slf4j
@Service
@RequiredArgsConstructor
public class ApplicationInstanceServiceImpl implements ApplicationInstanceService {

    private static final String APP_TYPE_SYSTEM = "SYSTEM";
    private static final String BUSINESS_TYPE_APPLICATION = "APPLICATION";
    private static final String STATUS_ACTIVE = ApplicationAccessPolicy.STATUS_ACTIVE;
    private static final String STATUS_ENABLED = "ENABLED";
    private static final String SCENE_TYPE_CHAT = "CHAT";
    private static final int MAX_INSTANCE_NAME = 64;
    private static final String SPEC_TYPE = "type";
    private static final String SPEC_ID = "id";
    private static final String SPEC_KEY = "key";
    private static final String REPAIR_REPAIRED = "REPAIRED";
    private static final String REPAIR_SKIPPED = "SKIPPED";
    private static final String REPAIR_FAILED = "FAILED";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final BizApplicationMapper applicationMapper;
    private final BizApplicationSceneMapper sceneMapper;
    private final BizApplicationInstanceMapper bindingMapper;
    private final BizApplicationMemberMapper memberMapper;
    private final InstanceSpi instanceSpi;
    private final InstanceCapabilitySpi instanceCapabilitySpi;
    private final CapabilityMcpSpi mcpSpi;
    private final RouteSpi routeSpi;
    private final UserSpi userSpi;
    private final ObjectProvider<SharedResourceResolver> sharedResourceResolverProvider;

    @Override
    public ApplicationInstanceVO current(Long applicationId, Long sceneId) {
        BizApplication app = requireReadableApplication(applicationId);
        BizApplicationScene scene = requireScene(applicationId, sceneId);
        BizApplicationInstance binding = findBinding(app, scene);
        return binding == null ? null : toVO(app, binding);
    }

    @Override
    @Transactional
    public ApplicationInstanceVO resolve(Long applicationId, Long sceneId) {
        BizApplication app = requireReadableApplication(applicationId);
        BizApplicationScene scene = requireScene(applicationId, sceneId);
        BizApplicationInstance existingBinding = findBinding(app, scene);
        Long previousInstanceId = existingBinding == null ? null : existingBinding.getInstanceId();
        if (existingBinding != null) {
            InstanceVO existing = loadInstanceForApp(app, previousInstanceId);
            if (existing != null && STATUS_ENABLED.equalsIgnoreCase(existing.getStatus())
                    && existing.getModelRouteId() != null) {
                instanceSpi.repairSceneInstanceOwnership(existing.getId(), app.getId(), scene.getId());
                return toVO(app, existingBinding);
            }
        }
        ApplicationAccessPolicy.assertCanManage(app, memberMapper);
        String scope = scopeOf(app);
        ModelRouteVO route = resolveDefaultRoute(app, scope);
        if (route == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    ResourceScope.USER.equals(scope)
                            ? "user default model route is not configured"
                            : "enterprise default model route is not configured");
        }
        String ownerUsername = ResourceScope.USER.equals(scope) ? ownerUsername(app) : null;
        if (ResourceScope.USER.equals(scope) && !StringUtils.hasText(ownerUsername)) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "application owner is not resolved");
        }
        CreateInstanceDTO dto = new CreateInstanceDTO();
        dto.setName(truncate(app.getName() + " / " + scene.getName(), MAX_INSTANCE_NAME));
        dto.setDescription("Application chat instance for " + app.getAppKey());
        dto.setModelRouteId(route.getId());
        dto.setInstanceRole(InstanceRole.CHAT.value());
        dto.setOwnerScope(scope);
        dto.setBusinessType(BUSINESS_TYPE_APPLICATION);
        dto.setAllowConsoleSession(true);
        dto.setAllowWidgetSession(true);
        InstanceVO instance = instanceSpi.createSceneInstance(
                dto, ownerUsername, app.getId(), scene.getId());
        BizApplicationInstance provisioned = upsertBinding(app, scene, instance.getId(), scope,
                bindingOwnerUserId(app, scope));
        if (previousInstanceId != null && !previousInstanceId.equals(instance.getId())) {
            archiveUnreferencedInstance(previousInstanceId, app.getId(), scene.getId());
        }
        applyTemplate(provisioned, instance.getId(), app);
        return toVO(app, provisioned);
    }

    @Override
    @Transactional
    public ApplicationInstanceVO bind(Long applicationId, Long sceneId, Long instanceId) {
        requireWritableApplication(applicationId);
        requireScene(applicationId, sceneId);
        throw new BizException(CommonErrorCode.PARAM_INVALID,
                "scene instances are provisioned automatically and cannot be bound manually");
    }

    @Override
    public List<ApplicationInstanceCandidateVO> candidates(Long applicationId, Long sceneId) {
        BizApplication app = requireReadableApplication(applicationId);
        requireScene(applicationId, sceneId);
        String scope = scopeOf(app);
        String owner = ResourceScope.USER.equals(scope) ? safeOwnerUsername(app) : null;
        TenantScope current = ApplicationAccessPolicy.currentScope();
        List<InstanceVO> instances = listCandidateInstances(scope, owner);
        if (instances.isEmpty()) {
            return List.of();
        }
        List<ApplicationInstanceCandidateVO> candidates = new ArrayList<>();
        for (InstanceVO instance : instances) {
            try {
                ApplicationInstanceCandidateVO candidate = toCandidate(app, instance, current, owner);
                if (candidate != null) {
                    candidates.add(candidate);
                }
            } catch (RuntimeException e) {
                log.warn("Skip application instance candidate: app={}, instance={}",
                        app.getId(), instance == null ? null : instance.getId(), e);
            }
        }
        return candidates;
    }

    private String safeOwnerUsername(BizApplication app) {
        try {
            String owner = ownerUsername(app);
            if (!StringUtils.hasText(owner)) {
                log.warn("Application owner username is unavailable: app={}", app.getId());
                return null;
            }
            return owner;
        } catch (RuntimeException e) {
            log.warn("Failed to resolve application owner username: app={}", app.getId(), e);
            return null;
        }
    }

    private ApplicationInstanceCandidateVO toCandidate(BizApplication app, InstanceVO instance,
                                                        TenantScope current, String owner) {
        if (instance == null || instance.getId() == null || instance.getModelRouteId() == null) {
            return null;
        }
        if (!ApplicationAccessPolicy.isInstanceBindableForApp(app, instance, current, owner)) {
            return null;
        }
        ModelRouteVO route = null;
        try {
            route = routeSpi.getRoute(instance.getModelRouteId());
        } catch (RuntimeException e) {
            // A removed route must not hide the candidate; it shows without model metadata.
            log.debug("Model route lookup failed for candidate instance: instance={}, route={}",
                    instance.getId(), instance.getModelRouteId(), e);
        }
        return new ApplicationInstanceCandidateVO(instance.getId(), instance.getName(),
                instance.getOwnerScope(), instance.getModelRouteId(),
                route == null ? null : route.getModelName(),
                route == null ? null : route.getProviderName(),
                instance.getStatus());
    }

    @Override
    public List<ApplicationInstanceReferenceVO> references(Collection<Long> instanceIds) {
        if (instanceIds == null || instanceIds.isEmpty()) {
            return List.of();
        }
        List<Long> ids = instanceIds.stream().filter(id -> id != null).distinct().toList();
        if (ids.isEmpty()) {
            return List.of();
        }
        List<BizApplicationInstance> bindings = bindingMapper.selectList(
                Wrappers.<BizApplicationInstance>lambdaQuery()
                        .in(BizApplicationInstance::getInstanceId, ids)
                        .eq(BizApplicationInstance::getDeleteFlag, false));
        if (bindings.isEmpty()) {
            return List.of();
        }
        List<Long> appIds = bindings.stream().map(BizApplicationInstance::getApplicationId)
                .distinct().toList();
        List<Long> sceneIds = bindings.stream().map(BizApplicationInstance::getSceneId)
                .distinct().toList();
        Map<Long, BizApplication> apps = new HashMap<>();
        for (BizApplication app : applicationMapper.selectBatchIds(appIds)) {
            apps.put(app.getId(), app);
        }
        Map<Long, BizApplicationScene> scenes = new HashMap<>();
        for (BizApplicationScene scene : sceneMapper.selectBatchIds(sceneIds)) {
            scenes.put(scene.getId(), scene);
        }
        Map<Long, List<ApplicationInstanceReferenceVO.ApplicationReferenceVO>> grouped =
                new HashMap<>();
        for (BizApplicationInstance binding : bindings) {
            BizApplication app = apps.get(binding.getApplicationId());
            BizApplicationScene scene = scenes.get(binding.getSceneId());
            if (app == null || scene == null) {
                continue;
            }
            grouped.computeIfAbsent(binding.getInstanceId(), key -> new ArrayList<>())
                    .add(new ApplicationInstanceReferenceVO.ApplicationReferenceVO(
                            app.getId(), app.getName(), scene.getId(), scene.getName()));
        }
        return grouped.entrySet().stream()
                .map(entry -> new ApplicationInstanceReferenceVO(entry.getKey(), entry.getValue()))
                .toList();
    }

    @Override
    @Transactional
    public List<ApplicationInstanceEnsureItemVO> ensureAll(boolean dryRun) {
        ApplicationAccessPolicy.assertSharedManagePermission();
        List<BizApplicationScene> scenes = sceneMapper.selectList(
                Wrappers.<BizApplicationScene>lambdaQuery()
                        .eq(BizApplicationScene::getSceneType, SCENE_TYPE_CHAT)
                        .eq(BizApplicationScene::getStatus, STATUS_ACTIVE)
                        .eq(BizApplicationScene::getDeleteFlag, false));
        Map<Long, BizApplication> apps = new HashMap<>();
        List<ApplicationInstanceEnsureItemVO> items = new ArrayList<>();
        for (BizApplicationScene scene : scenes) {
            BizApplication app = apps.computeIfAbsent(scene.getApplicationId(), id -> {
                BizApplication loaded = applicationMapper.selectById(id);
                return loaded;
            });
            if (app == null) {
                items.add(new ApplicationInstanceEnsureItemVO(scene.getApplicationId(),
                        scene.getId(), "SKIPPED", "application not found"));
                continue;
            }
            try {
                ApplicationAccessPolicy.assertCanManage(app, memberMapper);
            } catch (BizException e) {
                items.add(new ApplicationInstanceEnsureItemVO(app.getId(),
                        scene.getId(), "SKIPPED", "outside current scope"));
                continue;
            }
            try {
                BizApplicationInstance binding = findBinding(app, scene);
                if (binding != null) {
                    InstanceVO existing = loadInstanceForApp(app, binding.getInstanceId());
                    if (existing != null && STATUS_ENABLED.equalsIgnoreCase(existing.getStatus())) {
                        items.add(new ApplicationInstanceEnsureItemVO(app.getId(),
                                scene.getId(), "SKIPPED", "already bound"));
                        continue;
                    }
                }
                if (dryRun) {
                    items.add(new ApplicationInstanceEnsureItemVO(app.getId(),
                            scene.getId(), "WOULD_CREATE", null));
                    continue;
                }
                resolve(app.getId(), scene.getId());
                items.add(new ApplicationInstanceEnsureItemVO(app.getId(),
                        scene.getId(), "ENSURED", null));
            } catch (RuntimeException e) {
                items.add(new ApplicationInstanceEnsureItemVO(app.getId(),
                        scene.getId(), "FAILED", e.getMessage()));
            }
        }
        return items;
    }

    @Override
    @Transactional
    public ApplicationInstanceVO saveTemplate(Long applicationId, Long sceneId,
                                              ApplicationInstanceTemplateDTO dto) {
        BizApplication app = requireWritableApplication(applicationId);
        BizApplicationScene scene = requireScene(applicationId, sceneId);
        ApplicationInstanceVO current = resolve(app.getId(), scene.getId());
        BizApplicationInstance binding = bindingMapper.selectById(current.id());
        if (binding == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND,
                    "application instance binding not found");
        }
        binding.setSystemPrompt(dto.getSystemPrompt());
        binding.setCapabilitySpecs(dto.getCapabilitySpecs());
        binding.setInstanceConfig(dto.getInstanceConfig());
        binding.setTemplateInstanceId(dto.getTemplateInstanceId());
        bindingMapper.updateById(binding);
        applyTemplate(binding, binding.getInstanceId(), app);
        return toVO(app, binding);
    }

    @Override
    @Transactional
    public ApplicationInstanceRepairItemVO repair(Long applicationId, Long sceneId) {
        BizApplication app = requireWritableApplication(applicationId);
        BizApplicationScene scene = requireScene(applicationId, sceneId);
        BizApplicationInstance binding = findBinding(app, scene);
        if (binding == null || binding.getInstanceId() == null) {
            return new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(), null,
                    REPAIR_SKIPPED, "scene has no provisioned instance");
        }
        try {
            if (loadInstanceForApp(app, binding.getInstanceId()) == null) {
                return new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(),
                        binding.getInstanceId(), REPAIR_FAILED,
                        "bound instance is not accessible for the application owner scope");
            }
            instanceSpi.repairSceneInstanceOwnership(binding.getInstanceId(), app.getId(), scene.getId());
            applyTemplate(binding, binding.getInstanceId(), app);
            return new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(),
                    binding.getInstanceId(), REPAIR_REPAIRED, null);
        } catch (RuntimeException e) {
            log.warn("Failed to repair application instance: app={}, scene={}, instance={}",
                    app.getId(), scene.getId(), binding.getInstanceId(), e);
            return new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(),
                    binding.getInstanceId(), REPAIR_FAILED, e.getMessage());
        }
    }

    @Override
    public List<ApplicationInstanceRepairItemVO> repairAll(boolean dryRun) {
        ApplicationAccessPolicy.assertSharedManagePermission();
        List<BizApplicationScene> scenes = sceneMapper.selectList(
                Wrappers.<BizApplicationScene>lambdaQuery()
                        .eq(BizApplicationScene::getSceneType, SCENE_TYPE_CHAT)
                        .eq(BizApplicationScene::getStatus, STATUS_ACTIVE)
                        .eq(BizApplicationScene::getDeleteFlag, false));
        List<ApplicationInstanceRepairItemVO> items = new ArrayList<>();
        for (BizApplicationScene scene : scenes) {
            BizApplication app = applicationMapper.selectById(scene.getApplicationId());
            if (app == null) {
                continue;
            }
            try {
                ApplicationAccessPolicy.assertCanManage(app, memberMapper);
            } catch (BizException e) {
                continue;
            }
            BizApplicationInstance binding = findBinding(app, scene);
            if (binding == null || binding.getInstanceId() == null) {
                continue;
            }
            if (dryRun) {
                items.add(new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(),
                        binding.getInstanceId(), REPAIR_SKIPPED, "dryRun"));
                continue;
            }
            try {
                if (loadInstanceForApp(app, binding.getInstanceId()) == null) {
                    items.add(new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(),
                            binding.getInstanceId(), REPAIR_FAILED,
                            "bound instance is not accessible for the application owner scope"));
                    continue;
                }
                instanceSpi.repairSceneInstanceOwnership(binding.getInstanceId(), app.getId(), scene.getId());
                applyTemplate(binding, binding.getInstanceId(), app);
                items.add(new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(),
                        binding.getInstanceId(), REPAIR_REPAIRED, null));
            } catch (RuntimeException e) {
                items.add(new ApplicationInstanceRepairItemVO(app.getId(), scene.getId(),
                        binding.getInstanceId(), REPAIR_FAILED, e.getMessage()));
            }
        }
        return items;
    }

    @Override
    @Transactional
    public void archiveScene(Long applicationId, Long sceneId) {
        if (applicationId == null || sceneId == null) {
            return;
        }
        List<BizApplicationInstance> bindings = bindingMapper.selectList(
                Wrappers.<BizApplicationInstance>lambdaQuery()
                        .eq(BizApplicationInstance::getApplicationId, applicationId)
                        .eq(BizApplicationInstance::getSceneId, sceneId)
                        .eq(BizApplicationInstance::getDeleteFlag, false));
        archiveBindings(bindings);
    }

    @Override
    @Transactional
    public void archiveApplication(Long applicationId) {
        if (applicationId == null) {
            return;
        }
        List<BizApplicationInstance> bindings = bindingMapper.selectList(
                Wrappers.<BizApplicationInstance>lambdaQuery()
                        .eq(BizApplicationInstance::getApplicationId, applicationId)
                        .eq(BizApplicationInstance::getDeleteFlag, false));
        archiveBindings(bindings);
    }

    private void archiveBindings(List<BizApplicationInstance> bindings) {
        if (bindings == null || bindings.isEmpty()) {
            return;
        }
        Set<Long> instanceIds = new java.util.LinkedHashSet<>();
        for (BizApplicationInstance binding : bindings) {
            if (binding != null && binding.getInstanceId() != null) {
                instanceIds.add(binding.getInstanceId());
            }
        }
        for (BizApplicationInstance binding : bindings) {
            if (binding != null) {
                bindingMapper.deleteById(binding.getId());
            }
        }
        for (Long instanceId : instanceIds) {
            // Each archive call carries the owning scene; a shared instance is only archived once.
            BizApplicationInstance owner = bindings.stream()
                    .filter(item -> item != null && instanceId.equals(item.getInstanceId()))
                    .findFirst().orElse(null);
            if (owner != null) {
                instanceSpi.archiveSceneInstance(instanceId,
                        owner.getApplicationId(), owner.getSceneId());
            }
        }
    }

    private void archiveUnreferencedInstance(Long instanceId, Long applicationId, Long sceneId) {
        if (instanceId == null) {
            return;
        }
        long activeBindings = bindingMapper.selectCount(
                Wrappers.<BizApplicationInstance>lambdaQuery()
                        .eq(BizApplicationInstance::getInstanceId, instanceId)
                        .eq(BizApplicationInstance::getDeleteFlag, false));
        if (activeBindings == 0) {
            instanceSpi.archiveSceneInstance(instanceId, applicationId, sceneId);
        }
    }

    /**
     * Applies the binding template to its instance: prompt, sampling config, and capability
     * bindings. Idempotent so it can run on every provision and through the repair endpoint.
     */
    private void applyTemplate(BizApplicationInstance binding, Long instanceId, BizApplication app) {
        if (instanceId == null) {
            return;
        }
        InstanceVO template = binding.getTemplateInstanceId() == null
                ? null
                : loadInstanceForApp(app, binding.getTemplateInstanceId());

        String prompt = StringUtils.hasText(binding.getSystemPrompt())
                ? binding.getSystemPrompt()
                : template == null ? null : template.getSystemPrompt();
        if (StringUtils.hasText(prompt)) {
            instanceSpi.updateSystemPrompt(instanceId, prompt);
        }

        String config = StringUtils.hasText(binding.getInstanceConfig())
                ? binding.getInstanceConfig()
                : template == null ? null : template.getConfig();
        if (StringUtils.hasText(config)) {
            instanceSpi.updateInstanceConfig(instanceId, config);
        }

        bindCapabilities(binding, instanceId, template, app);
    }

    private void bindCapabilities(BizApplicationInstance binding, Long instanceId,
                                  InstanceVO template, BizApplication app) {
        List<CapabilitySpec> specs = parseCapabilitySpecs(binding.getCapabilitySpecs());
        if (specs.isEmpty() && template != null) {
            // Template copy intentionally excludes personal skills: only tenant-level capability
            // types travel with the template.
            for (CapabilityVO capability : instanceCapabilitySpi.getCapabilitiesByInstance(template.getId())) {
                if (isTemplateCopyable(capability.getCapabilityType())) {
                    specs.add(new CapabilitySpec(capability.getCapabilityType(),
                            capability.getCapabilityId(), null));
                }
            }
        }
        if (specs.isEmpty()) {
            return;
        }
        List<BatchCreateInstanceCapabilityDTO.CapabilityItem> items = new ArrayList<>();
        for (CapabilitySpec spec : specs) {
            String type = normalizeType(spec.type());
            if (type == null) {
                continue;
            }
            Long capabilityId = resolveCapabilityId(spec, app);
            if (capabilityId == null) {
                log.warn("Skip unresolved application capability: type={}, key={}, id={}",
                        spec.type(), spec.key(), spec.id());
                continue;
            }
            BatchCreateInstanceCapabilityDTO.CapabilityItem item =
                    new BatchCreateInstanceCapabilityDTO.CapabilityItem();
            item.setInstanceId(instanceId);
            item.setCapabilityType(type);
            item.setCapabilityId(capabilityId);
            item.setStatus(InstanceCapabilityEnum.STATUS_ENABLED);
            items.add(item);
        }
        if (items.isEmpty()) {
            return;
        }
        BatchCreateInstanceCapabilityDTO dto = new BatchCreateInstanceCapabilityDTO();
        dto.setCapabilities(items);
        instanceCapabilitySpi.batchCreateCapabilities(dto);
    }

    private Long resolveCapabilityId(CapabilitySpec spec, BizApplication app) {
        if (spec.id() != null) {
            return spec.id();
        }
        if (!StringUtils.hasText(spec.key())) {
            return null;
        }
        String type = normalizeType(spec.type());
        if (InstanceCapabilityEnum.CAPABILITY_TYPE_MCP.equals(type)) {
            McpVO mcp = ensureApplicationMcp(app, spec.key());
            if (mcp == null) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "application MCP service is not configured: " + spec.key());
            }
            return mcp.getId();
        }
        return null;
    }

    /**
     * Resolves a logical MCP capability of an application, registering it from the application's
     * config when absent. The MCP server definition (and any credential) is application-dimension
     * data in {@code biz_application.config}, not global deployment configuration.
     */
    private McpVO ensureApplicationMcp(BizApplication app, String key) {
        McpVO existing = mcpSpi.findByCapabilityKey(key);
        if (existing != null) {
            return existing;
        }
        JsonNode spec = mcpSpec(app, key);
        if (spec == null) {
            return null;
        }
        String serverUrl = text(spec, "serverUrl");
        if (!StringUtils.hasText(serverUrl)) {
            log.warn("Application MCP spec has no serverUrl: app={}, key={}", app.getId(), key);
            return null;
        }
        CreateMcpDTO dto = new CreateMcpDTO();
        dto.setName(key);
        dto.setDescription(text(spec, "description"));
        dto.setServerUrl(serverUrl);
        dto.setServerType(StringUtils.hasText(text(spec, "serverType"))
                ? text(spec, "serverType") : "http");
        dto.setAuthConfig(authConfig(spec));
        dto.setCapabilityKey(key);
        log.info("Registering application MCP capability: app={}, key={}, url={}",
                app.getId(), key, serverUrl);
        return mcpSpi.createMcp(dto);
    }

    private static JsonNode mcpSpec(BizApplication app, String key) {
        if (!StringUtils.hasText(app.getConfig())) {
            return null;
        }
        try {
            JsonNode root = JSON.readTree(app.getConfig());
            JsonNode mcp = root == null ? null : root.path("mcp").path(key);
            return mcp != null && mcp.isObject() ? mcp : null;
        } catch (Exception e) {
            log.warn("Invalid application config JSON, MCP spec ignored: app={}", app.getId());
            return null;
        }
    }

    private static String authConfig(JsonNode spec) {
        JsonNode auth = spec.get("authConfig");
        if (auth == null || auth.isNull()) {
            return "{\"mode\":\"AS_USER\"}";
        }
        return auth.isTextual() ? auth.asText() : auth.toString();
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node == null ? null : node.get(field);
        return value != null && value.isValueNode() ? value.asText() : null;
    }

    private static boolean isTemplateCopyable(String capabilityType) {
        String type = normalizeType(capabilityType);
        return InstanceCapabilityEnum.CAPABILITY_TYPE_MCP.equals(type)
                || InstanceCapabilityEnum.CAPABILITY_TYPE_MCP_HUB.equals(type)
                || InstanceCapabilityEnum.CAPABILITY_TYPE_CLI.equals(type)
                || InstanceCapabilityEnum.CAPABILITY_TYPE_BUILTIN.equals(type);
    }

    private static String normalizeType(String capabilityType) {
        if (!StringUtils.hasText(capabilityType)) {
            return null;
        }
        String type = capabilityType.trim().toLowerCase();
        Set<String> known = new HashSet<>(List.of(
                InstanceCapabilityEnum.CAPABILITY_TYPE_MCP,
                InstanceCapabilityEnum.CAPABILITY_TYPE_MCP_HUB,
                InstanceCapabilityEnum.CAPABILITY_TYPE_SKILL,
                InstanceCapabilityEnum.CAPABILITY_TYPE_SKILL_HUB,
                InstanceCapabilityEnum.CAPABILITY_TYPE_CLI,
                InstanceCapabilityEnum.CAPABILITY_TYPE_BUILTIN));
        return known.contains(type) ? type : null;
    }

    private static List<CapabilitySpec> parseCapabilitySpecs(String specsJson) {
        List<CapabilitySpec> specs = new ArrayList<>();
        if (!StringUtils.hasText(specsJson)) {
            return specs;
        }
        try {
            JsonNode root = JSON.readTree(specsJson);
            if (root == null || !root.isArray()) {
                return specs;
            }
            for (JsonNode node : root) {
                if (node == null || !node.isObject()) {
                    continue;
                }
                String type = node.hasNonNull(SPEC_TYPE) ? node.get(SPEC_TYPE).asText() : null;
                Long id = node.hasNonNull(SPEC_ID) ? node.get(SPEC_ID).asLong() : null;
                String key = node.hasNonNull(SPEC_KEY) ? node.get(SPEC_KEY).asText() : null;
                specs.add(new CapabilitySpec(type, id, key));
            }
        } catch (Exception e) {
            log.warn("Invalid capabilitySpecs JSON, ignored: {}", e.getMessage());
        }
        return specs;
    }

    private record CapabilitySpec(String type, Long id, String key) {
    }

    private BizApplicationInstance upsertBinding(BizApplication app, BizApplicationScene scene,
                                                 Long instanceId, String scope, Long ownerUserId) {
        BizApplicationInstance existing = findBinding(app, scene);
        if (existing != null) {
            existing.setInstanceId(instanceId);
            existing.setStatus(STATUS_ACTIVE);
            existing.setOwnerScope(scope);
            existing.setOwnerUserId(ownerUserId);
            bindingMapper.updateById(existing);
            return existing;
        }
        BizApplicationInstance binding = new BizApplicationInstance();
        binding.setTenantId(app.getTenantId());
        binding.setApplicationId(app.getId());
        binding.setSceneId(scene.getId());
        binding.setOwnerScope(scope);
        binding.setOwnerUserId(ownerUserId);
        binding.setInstanceId(instanceId);
        binding.setStatus(STATUS_ACTIVE);
        try {
            bindingMapper.insert(binding);
            return binding;
        } catch (DuplicateKeyException e) {
            BizApplicationInstance concurrent = findBinding(app, scene);
            if (concurrent == null) {
                throw e;
            }
            return concurrent;
        }
    }

    private BizApplicationInstance findBinding(BizApplication app, BizApplicationScene scene) {
        String scope = scopeOf(app);
        return bindingMapper.selectOne(Wrappers.<BizApplicationInstance>lambdaQuery()
                .eq(BizApplicationInstance::getTenantId, app.getTenantId())
                .eq(BizApplicationInstance::getApplicationId, app.getId())
                .eq(BizApplicationInstance::getSceneId, scene.getId())
                .eq(BizApplicationInstance::getOwnerScope, scope)
                .eq(ResourceScope.USER.equals(scope) && app.getOwnerUserId() != null,
                        BizApplicationInstance::getOwnerUserId, app.getOwnerUserId())
                .isNull(!ResourceScope.USER.equals(scope) || app.getOwnerUserId() == null,
                        BizApplicationInstance::getOwnerUserId)
                .eq(BizApplicationInstance::getDeleteFlag, false)
                .last("LIMIT 1"));
    }

    private ApplicationInstanceVO toVO(BizApplication app, BizApplicationInstance binding) {
        InstanceVO instance = loadInstanceForApp(app, binding.getInstanceId());
        ModelRouteVO route = null;
        if (instance != null && instance.getModelRouteId() != null) {
            try {
                route = routeSpi.getRouteForRuntime(instance.getModelRouteId());
            } catch (RuntimeException ignored) {
                // A removed route must not break scene inspection.
            }
        }
        return new ApplicationInstanceVO(binding.getId(), binding.getApplicationId(),
                binding.getSceneId(), binding.getOwnerScope(), binding.getOwnerUserId(),
                binding.getInstanceId(),
                instance == null ? null : instance.getName(),
                instance == null ? null : instance.getStatus(),
                instance == null ? null : instance.getModelRouteId(),
                route == null ? null : route.getModelName(),
                route == null ? null : route.getProviderName(),
                binding.getStatus(),
                binding.getSystemPrompt(),
                binding.getCapabilitySpecs(),
                binding.getInstanceConfig(),
                binding.getTemplateInstanceId());
    }

    private BizApplication requireReadableApplication(Long applicationId) {
        BizApplication app = requireApplication(applicationId);
        ApplicationAccessPolicy.assertCanRead(app, memberMapper);
        return app;
    }

    private BizApplication requireWritableApplication(Long applicationId) {
        BizApplication app = requireApplication(applicationId);
        if (APP_TYPE_SYSTEM.equals(app.getAppType())) {
            throw new BizException(CommonErrorCode.FORBIDDEN, "system application is immutable");
        }
        ApplicationAccessPolicy.assertCanManage(app, memberMapper);
        return app;
    }

    private BizApplication requireApplication(Long applicationId) {
        if (applicationId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "applicationId is required");
        }
        BizApplication app = applicationMapper.selectById(applicationId);
        if (app == null) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application not found");
        }
        return app;
    }

    private BizApplicationScene requireScene(Long applicationId, Long sceneId) {
        if (sceneId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "sceneId is required");
        }
        BizApplicationScene scene = sceneMapper.selectById(sceneId);
        if (scene == null || !applicationId.equals(scene.getApplicationId())) {
            throw new BizException(CommonErrorCode.RESOURCE_NOT_FOUND, "application scene not found");
        }
        if (!SCENE_TYPE_CHAT.equalsIgnoreCase(scene.getSceneType())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "only chat scenes have an agent instance");
        }
        return scene;
    }

    private static String scopeOf(BizApplication app) {
        return ApplicationAccessPolicy.requireStoredScope(app);
    }

    private static boolean sharedScope(String scope) {
        return ResourceScope.ENTERPRISE.equals(scope)
                || ResourceScope.ORGANIZATION.equals(scope)
                || ResourceScope.PLATFORM.equals(scope);
    }

    private static Long bindingOwnerUserId(BizApplication app, String scope) {
        return ResourceScope.USER.equals(scope) ? app.getOwnerUserId() : null;
    }

    private List<InstanceVO> listCandidateInstances(String scope, String owner) {
        Map<Long, InstanceVO> merged = new LinkedHashMap<>();
        if (ResourceScope.USER.equals(scope)) {
            addInstancesSafely(merged, ResourceScope.USER, owner);
            addInstancesSafely(merged, ResourceScope.ENTERPRISE, null);
            addInstancesSafely(merged, ResourceScope.ORGANIZATION, null);
        } else if (ResourceScope.ENTERPRISE.equals(scope)) {
            addInstancesSafely(merged, ResourceScope.ENTERPRISE, null);
        } else if (ResourceScope.ORGANIZATION.equals(scope)) {
            addInstancesSafely(merged, ResourceScope.ENTERPRISE, null);
            addInstancesSafely(merged, ResourceScope.ORGANIZATION, null);
        } else if (ResourceScope.PLATFORM.equals(scope)) {
            addInstancesSafely(merged, ResourceScope.PLATFORM, null);
        }
        return new ArrayList<>(merged.values());
    }

    private void addInstancesSafely(Map<Long, InstanceVO> target, String scope, String owner) {
        try {
            addInstances(target, instanceSpi.listChatInstances(scope, owner));
        } catch (RuntimeException e) {
            log.warn("Skipping candidate instance scope {}: {}", scope, e.getMessage());
        }
    }

    private static void addInstances(Map<Long, InstanceVO> target, List<InstanceVO> instances) {
        if (instances == null || instances.isEmpty()) {
            return;
        }
        for (InstanceVO instance : instances) {
            if (instance != null && instance.getId() != null) {
                target.putIfAbsent(instance.getId(), instance);
            }
        }
    }

    private ModelRouteVO resolveDefaultRoute(BizApplication app, String scope) {
        SharedResourceResolver resolver = sharedResourceResolver();
        if (ResourceScope.USER.equals(scope)) {
            String owner = ownerUsername(app);
            ModelRouteVO route = null;
            if (resolver != null && StringUtils.hasText(owner)) {
                SharedResourceRef ref = resolver.resolveDefaultRouteForPersonal(
                        owner, app.getTenantId());
                if (ref != null) {
                    route = routeSpi.getRoute(ref.resourceId());
                }
            }
            if (route == null && StringUtils.hasText(owner)) {
                route = routeSpi.getUserDefaultRoute(owner);
            }
            if (route != null) {
                return route;
            }
            Long enterpriseRootId = ApplicationAccessPolicy.enterpriseRootId(
                    ApplicationAccessPolicy.currentScope());
            return resolveEnterpriseDefaultRoute(
                    enterpriseRootId != null ? enterpriseRootId : app.getTenantId(), resolver);
        }
        Long enterpriseRootId;
        if (ResourceScope.ENTERPRISE.equals(scope)) {
            enterpriseRootId = app.getTenantId();
        } else if (ResourceScope.ORGANIZATION.equals(scope)) {
            enterpriseRootId = ApplicationAccessPolicy.enterpriseRootId(
                    ApplicationAccessPolicy.currentScope());
        } else {
            enterpriseRootId = app.getTenantId();
        }
        return resolveEnterpriseDefaultRoute(enterpriseRootId, resolver);
    }

    private ModelRouteVO resolveEnterpriseDefaultRoute(Long enterpriseRootId,
                                                       SharedResourceResolver resolver) {
        if (enterpriseRootId == null) {
            return null;
        }
        if (resolver != null) {
            SharedResourceRef ref = resolver.resolveEnterpriseDefaultRoute(enterpriseRootId);
            if (ref != null) {
                ModelRouteVO route = routeSpi.getRoute(ref.resourceId());
                if (route != null) {
                    return route;
                }
            }
        }
        return routeSpi.getTenantDefaultRoute(enterpriseRootId);
    }

    private SharedResourceResolver sharedResourceResolver() {
        return sharedResourceResolverProvider == null
                ? null : sharedResourceResolverProvider.getIfAvailable();
    }

    /**
     * Loads an instance for the application binding and validates it against the current
     * tenant context. Shared instances are additionally resolved through the shared
     * resource resolver when one is available.
     */
    private InstanceVO loadInstanceForApp(BizApplication app, Long instanceId) {
        if (instanceId == null) {
            return null;
        }
        InstanceVO instance = instanceSpi.getInstanceShared(instanceId);
        if (instance == null) {
            return null;
        }
        String instanceScope = ApplicationAccessPolicy.storedScope(instance.getOwnerScope());
        if (instanceScope == null) {
            return null;
        }
        if (sharedScope(instanceScope)) {
            SharedResourceResolver resolver = sharedResourceResolver();
            if (resolver != null
                    && resolver.resolveSharedInstanceForRuntime(instanceId) == null) {
                return null;
            }
        }
        if (!ApplicationAccessPolicy.isInstanceBindableForApp(
                app, instance, ApplicationAccessPolicy.currentScope(), ownerUsername(app))) {
            return null;
        }
        return instance;
    }

    private void assertSharedInstanceResolvable(InstanceVO instance) {
        String instanceScope = ApplicationAccessPolicy.storedScope(instance.getOwnerScope());
        if (!sharedScope(instanceScope)) {
            return;
        }
        SharedResourceResolver resolver = sharedResourceResolver();
        if (resolver != null
                && resolver.resolveSharedInstanceForRuntime(instance.getId()) == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "agent instance is not accessible from the current context");
        }
    }

    private String ownerUsername(BizApplication app) {
        Long ownerId = app.getOwnerUserId();
        if (ownerId == null) {
            return StringUtils.hasText(app.getCreatedBy()) ? app.getCreatedBy() : null;
        }
        Long currentUserId = AuthContext.getUserId();
        String currentUsername = AuthContext.getUsername();
        if (ownerId.equals(currentUserId) && StringUtils.hasText(currentUsername)) {
            return currentUsername;
        }
        KeyedList<Long, UserIdentityVO> identities = userSpi.identityMap(List.of(ownerId));
        UserIdentityVO identity = identities == null ? null : identities.get(ownerId);
        return identity == null ? null : identity.getUsername();
    }

    private static String truncate(String value, int max) {
        String text = value == null ? "" : value.trim();
        return text.length() <= max ? text : text.substring(0, max);
    }
}
