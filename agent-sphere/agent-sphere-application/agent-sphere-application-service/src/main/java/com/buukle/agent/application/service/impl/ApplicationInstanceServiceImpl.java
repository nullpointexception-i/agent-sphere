package com.buukle.agent.application.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationInstance;
import com.buukle.agent.application.domain.BizApplicationScene;
import com.buukle.agent.application.dtvo.ApplicationInstanceEnsureItemVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceReferenceVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.repository.BizApplicationInstanceMapper;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.application.service.ApplicationInstanceService;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.dtvo.vo.UserIdentityVO;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Maintains the application-layer binding from chat scenes to agent instances. */
@Service
@RequiredArgsConstructor
public class ApplicationInstanceServiceImpl implements ApplicationInstanceService {

    private static final String SCOPE_TENANT = "TENANT";
    private static final String SCOPE_USER = "USER";
    private static final String VISIBILITY_TENANT = "TENANT";
    private static final String BUSINESS_TYPE_APPLICATION = "APPLICATION";
    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_ENABLED = "ENABLED";
    private static final String SCENE_TYPE_CHAT = "CHAT";
    private static final int MAX_INSTANCE_NAME = 64;

    private final BizApplicationMapper applicationMapper;
    private final BizApplicationSceneMapper sceneMapper;
    private final BizApplicationInstanceMapper bindingMapper;
    private final InstanceSpi instanceSpi;
    private final RouteSpi routeSpi;
    private final UserSpi userSpi;

    @Override
    public ApplicationInstanceVO current(Long applicationId, Long sceneId) {
        BizApplication app = requireApplication(applicationId);
        BizApplicationScene scene = requireScene(applicationId, sceneId);
        BizApplicationInstance binding = findBinding(app, scene);
        return binding == null ? null : toVO(binding);
    }

    @Override
    @Transactional
    public ApplicationInstanceVO resolve(Long applicationId, Long sceneId) {
        BizApplication app = requireApplication(applicationId);
        BizApplicationScene scene = requireScene(applicationId, sceneId);
        BizApplicationInstance binding = findBinding(app, scene);
        if (binding != null) {
            InstanceVO existing = instanceSpi.getInstanceShared(binding.getInstanceId());
            if (existing != null && STATUS_ENABLED.equalsIgnoreCase(existing.getStatus())
                    && existing.getModelRouteId() != null) {
                return toVO(binding);
            }
        }
        String scope = scopeOf(app);
        ModelRouteVO route = scope.equals(SCOPE_TENANT)
                ? routeSpi.getTenantDefaultRoute(app.getTenantId())
                : userDefaultRoute(app);
        if (route == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    scope.equals(SCOPE_TENANT)
                            ? "tenant default model route is not configured"
                            : "user default model route is not configured");
        }
        String ownerUsername = scope.equals(SCOPE_TENANT) ? null : ownerUsername(app);
        CreateInstanceDTO dto = new CreateInstanceDTO();
        dto.setName(truncate(app.getName() + " / " + scene.getName(), MAX_INSTANCE_NAME));
        dto.setDescription("Application chat instance for " + app.getAppKey());
        dto.setModelRouteId(route.getId());
        dto.setInstanceRole(InstanceRole.CHAT.value());
        dto.setOwnerScope(scope);
        dto.setBusinessType(BUSINESS_TYPE_APPLICATION);
        dto.setAllowConsoleSession(true);
        dto.setAllowWidgetSession(true);
        InstanceVO instance = ownerUsername == null
                ? instanceSpi.createInstance(dto)
                : instanceSpi.createManagedInstance(dto, ownerUsername);
        return toVO(upsertBinding(app, scene, instance.getId(), scope,
                SCOPE_USER.equals(scope) ? app.getOwnerUserId() : null));
    }

    @Override
    @Transactional
    public ApplicationInstanceVO bind(Long applicationId, Long sceneId, Long instanceId) {
        BizApplication app = requireApplication(applicationId);
        BizApplicationScene scene = requireScene(applicationId, sceneId);
        if (instanceId == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "instanceId is required");
        }
        InstanceVO instance = instanceSpi.getInstanceShared(instanceId);
        if (instance == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "agent instance not found");
        }
        if (!STATUS_ENABLED.equalsIgnoreCase(instance.getStatus())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "agent instance is not enabled");
        }
        if (!InstanceRole.CHAT.value().equalsIgnoreCase(instance.getInstanceRole())) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "agent instance must be a chat instance");
        }
        if (instance.getModelRouteId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "agent instance has no model route");
        }
        ModelRouteVO route = routeSpi.getRoute(instance.getModelRouteId());
        String scope = scopeOf(app);
        if (SCOPE_TENANT.equals(scope)) {
            if (!SCOPE_TENANT.equalsIgnoreCase(instance.getOwnerScope())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "tenant applications require a tenant-owned instance");
            }
            if (route != null && !SCOPE_TENANT.equalsIgnoreCase(route.getOwnerScope())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "instance model route must be tenant-owned");
            }
        } else {
            if (!SCOPE_USER.equalsIgnoreCase(instance.getOwnerScope())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "private applications require a user-owned instance");
            }
            String owner = ownerUsername(app);
            if (owner != null && !owner.equals(instance.getCreatedBy())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "agent instance belongs to another user");
            }
            if (route != null && !SCOPE_USER.equalsIgnoreCase(route.getOwnerScope())) {
                throw new BizException(CommonErrorCode.PARAM_INVALID,
                        "instance model route must be user-owned");
            }
        }
        return toVO(upsertBinding(app, scene, instanceId, scope,
                SCOPE_USER.equals(scope) ? app.getOwnerUserId() : null));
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
                BizApplicationInstance binding = findBinding(app, scene);
                if (binding != null) {
                    InstanceVO existing = instanceSpi.getInstanceShared(binding.getInstanceId());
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
                .eq(SCOPE_USER.equals(scope), BizApplicationInstance::getOwnerUserId,
                        app.getOwnerUserId())
                .isNull(SCOPE_TENANT.equals(scope), BizApplicationInstance::getOwnerUserId)
                .eq(BizApplicationInstance::getDeleteFlag, false)
                .last("LIMIT 1"));
    }

    private ApplicationInstanceVO toVO(BizApplicationInstance binding) {
        InstanceVO instance = instanceSpi.getInstanceShared(binding.getInstanceId());
        ModelRouteVO route = null;
        if (instance != null && instance.getModelRouteId() != null) {
            try {
                route = routeSpi.getRoute(instance.getModelRouteId());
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
                binding.getStatus());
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
        return VISIBILITY_TENANT.equalsIgnoreCase(app.getVisibility()) ? SCOPE_TENANT : SCOPE_USER;
    }

    private ModelRouteVO userDefaultRoute(BizApplication app) {
        String username = ownerUsername(app);
        return username == null ? null : routeSpi.getUserDefaultRoute(username);
    }

    private String ownerUsername(BizApplication app) {
        Long ownerId = app.getOwnerUserId();
        if (ownerId == null) {
            return StringUtils.hasText(app.getCreatedBy()) ? app.getCreatedBy() : null;
        }
        Map<Long, UserIdentityVO> identities = userSpi.identityMap(List.of(ownerId));
        UserIdentityVO identity = identities == null ? null : identities.get(ownerId);
        return identity == null ? null : identity.getUsername();
    }

    private static String truncate(String value, int max) {
        String text = value == null ? "" : value.trim();
        return text.length() <= max ? text : text.substring(0, max);
    }
}
