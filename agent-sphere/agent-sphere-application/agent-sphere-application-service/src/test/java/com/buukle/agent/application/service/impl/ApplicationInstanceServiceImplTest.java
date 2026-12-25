package com.buukle.agent.application.service.impl;

import com.buukle.agent.application.domain.BizApplication;
import com.buukle.agent.application.domain.BizApplicationInstance;
import com.buukle.agent.application.domain.BizApplicationScene;
import com.buukle.agent.application.dtvo.ApplicationInstanceCandidateVO;
import com.buukle.agent.application.dtvo.ApplicationInstanceVO;
import com.buukle.agent.application.repository.BizApplicationInstanceMapper;
import com.buukle.agent.application.repository.BizApplicationMapper;
import com.buukle.agent.application.repository.BizApplicationMemberMapper;
import com.buukle.agent.application.repository.BizApplicationSceneMapper;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.SharedResourceRef;
import com.buukle.agent.common.resource.SharedResourceResolver;
import com.buukle.agent.common.resource.SharedResourceType;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.spi.InstanceCapabilitySpi;
import com.buukle.agent.instance.spi.InstanceSpi;
import com.buukle.agent.instance.spi.UserSpi;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.util.Arrays;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Candidate filtering, binding scope checks, and runtime shared-instance resolution. */
@ExtendWith(MockitoExtension.class)
class ApplicationInstanceServiceImplTest {

    private static final Long APP_ID = 1L;
    private static final Long SCENE_ID = 5L;
    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 10L;
    private static final Long OWNER_USER_ID = 7L;
    private static final String OWNER_USERNAME = "owner";
    private static final String ADMIN_USERNAME = "admin";

    @Mock
    private BizApplicationMapper applicationMapper;
    @Mock
    private BizApplicationSceneMapper sceneMapper;
    @Mock
    private BizApplicationInstanceMapper bindingMapper;
    @Mock
    private BizApplicationMemberMapper memberMapper;
    @Mock
    private InstanceSpi instanceSpi;
    @Mock
    private InstanceCapabilitySpi instanceCapabilitySpi;
    @Mock
    private CapabilityMcpSpi mcpSpi;
    @Mock
    private RouteSpi routeSpi;
    @Mock
    private UserSpi userSpi;
    @Mock
    private ObjectProvider<SharedResourceResolver> sharedResourceResolverProvider;
    @Mock
    private SharedResourceResolver sharedResourceResolver;

    @InjectMocks
    private ApplicationInstanceServiceImpl service;

    @AfterEach
    void tearDown() {
        AuthContext.clear();
        TenantContext.clear();
        TenantScopeHolder.clear();
    }

    @Test
    void enterpriseApplicationCandidatesOnlyIncludeEnterpriseInstances() {
        login(OWNER_USER_ID, ADMIN_USERNAME, ENTERPRISE_ID,
                Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(ResourceScope.ENTERPRISE, ENTERPRISE_ID, null, ADMIN_USERNAME);
        stubScene(app);
        InstanceVO enterprise = instance(101L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 131L);
        InstanceVO personal = instance(102L, "Personal chat", ResourceScope.USER,
                ENTERPRISE_ID, ADMIN_USERNAME, 132L);
        InstanceVO organization = instance(103L, "Org chat", ResourceScope.ORGANIZATION,
                ORGANIZATION_ID, ADMIN_USERNAME, 133L);
        when(instanceSpi.listChatInstances(ResourceScope.ENTERPRISE, null))
                .thenReturn(List.of(enterprise, personal, organization));
        ModelRouteVO route = route(131L, ResourceScope.ENTERPRISE);
        route.setModelName("deepseek-flash");
        route.setProviderName("Enterprise Provider");
        when(routeSpi.getRoute(131L)).thenReturn(route);

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(1, candidates.size());
        ApplicationInstanceCandidateVO candidate = candidates.getFirst();
        assertEquals(101L, candidate.id());
        assertEquals(ResourceScope.ENTERPRISE, candidate.ownerScope());
        assertEquals("deepseek-flash", candidate.modelName());
        assertEquals("Enterprise Provider", candidate.providerName());
    }

    @Test
    void personalApplicationCandidatesIncludeOwnerPersonalAndAccessibleSharedInstances() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID, Set.of());
        BizApplication app = application(ResourceScope.USER, ENTERPRISE_ID, OWNER_USER_ID, OWNER_USERNAME);
        stubScene(app);
        InstanceVO own = instance(55L, "My chat", ResourceScope.USER,
                ENTERPRISE_ID, OWNER_USERNAME, 12L);
        InstanceVO other = instance(56L, "Other chat", ResourceScope.USER,
                ENTERPRISE_ID, "other", 13L);
        InstanceVO shared = instance(57L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 14L);
        when(instanceSpi.listChatInstances(ResourceScope.USER, OWNER_USERNAME))
                .thenReturn(List.of(own, other));
        when(instanceSpi.listChatInstances(ResourceScope.ENTERPRISE, null))
                .thenReturn(List.of(shared));
        when(instanceSpi.listChatInstances(ResourceScope.ORGANIZATION, null))
                .thenReturn(List.of());
        when(routeSpi.getRoute(12L)).thenReturn(route(12L, ResourceScope.USER));
        when(routeSpi.getRoute(14L)).thenReturn(route(14L, ResourceScope.ENTERPRISE));

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(List.of(55L, 57L), candidates.stream().map(ApplicationInstanceCandidateVO::id).toList());
    }

    @Test
    void systemApplicationCandidatesLoadWithReadAccess() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID,
                Set.of(PermissionCodes.APPLICATION_READ));
        BizApplication app = application(ResourceScope.ENTERPRISE, ENTERPRISE_ID, null, ADMIN_USERNAME);
        app.setAppType("SYSTEM");
        stubScene(app);
        InstanceVO enterprise = instance(101L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 131L);
        InstanceVO personal = instance(102L, "Personal chat", ResourceScope.USER,
                ENTERPRISE_ID, OWNER_USERNAME, 132L);
        when(instanceSpi.listChatInstances(ResourceScope.ENTERPRISE, null))
                .thenReturn(List.of(enterprise, personal));
        when(routeSpi.getRoute(131L)).thenReturn(route(131L, ResourceScope.ENTERPRISE));

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(List.of(101L),
                candidates.stream().map(ApplicationInstanceCandidateVO::id).toList());
    }

    @Test
    void personalCandidatesSurviveOwnerLookupAndScopeFailures() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID, Set.of());
        AuthContext.setUsername(null);
        BizApplication app = application(ResourceScope.USER, ENTERPRISE_ID, OWNER_USER_ID, OWNER_USERNAME);
        stubScene(app);
        InstanceVO own = instance(55L, "My chat", ResourceScope.USER,
                ENTERPRISE_ID, OWNER_USERNAME, 12L);
        InstanceVO shared = instance(57L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 14L);
        when(userSpi.identityMap(any())).thenThrow(new RuntimeException("identity lookup failed"));
        when(instanceSpi.listChatInstances(ResourceScope.USER, null)).thenReturn(List.of(own));
        when(instanceSpi.listChatInstances(ResourceScope.ENTERPRISE, null)).thenReturn(List.of(shared));
        when(instanceSpi.listChatInstances(ResourceScope.ORGANIZATION, null))
                .thenThrow(new BizException(CommonErrorCode.FORBIDDEN, "unsupported scope"));
        when(routeSpi.getRoute(14L)).thenReturn(route(14L, ResourceScope.ENTERPRISE));

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(List.of(57L),
                candidates.stream().map(ApplicationInstanceCandidateVO::id).toList());
    }

    @Test
    void candidatesSkipMalformedInstancesAndSurviveRouteFailures() {
        login(OWNER_USER_ID, ADMIN_USERNAME, ENTERPRISE_ID, Set.of());
        BizApplication app = application(ResourceScope.ENTERPRISE, ENTERPRISE_ID, null, ADMIN_USERNAME);
        stubScene(app);
        InstanceVO noRoute = instance(101L, "No route", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, null);
        InstanceVO routeFailure = instance(102L, "Route failure", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 132L);
        InstanceVO valid = instance(103L, "Valid", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 133L);
        when(instanceSpi.listChatInstances(ResourceScope.ENTERPRISE, null))
                .thenReturn(Arrays.asList(null, noRoute, routeFailure, valid));
        when(routeSpi.getRoute(132L)).thenThrow(new RuntimeException("route removed"));
        ModelRouteVO route = route(133L, ResourceScope.ENTERPRISE);
        route.setModelName("deepseek-flash");
        when(routeSpi.getRoute(133L)).thenReturn(route);

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(List.of(102L, 103L),
                candidates.stream().map(ApplicationInstanceCandidateVO::id).toList());
        assertNull(candidates.getFirst().modelName());
        assertEquals("deepseek-flash", candidates.get(1).modelName());
    }

    @Test
    void organizationApplicationCandidatesIncludeEnterpriseAndOrganizationInstances() {
        loginOrganization(OWNER_USER_ID, OWNER_USERNAME);
        BizApplication app = application(ResourceScope.ORGANIZATION, ORGANIZATION_ID, null, OWNER_USERNAME);
        stubScene(app);
        InstanceVO enterprise = instance(101L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 131L);
        InstanceVO organization = instance(102L, "Org chat", ResourceScope.ORGANIZATION,
                ORGANIZATION_ID, ADMIN_USERNAME, 132L);
        InstanceVO personal = instance(103L, "Personal chat", ResourceScope.USER,
                ENTERPRISE_ID, OWNER_USERNAME, 133L);
        when(instanceSpi.listChatInstances(ResourceScope.ENTERPRISE, null))
                .thenReturn(List.of(enterprise, personal));
        when(instanceSpi.listChatInstances(ResourceScope.ORGANIZATION, null))
                .thenReturn(List.of(organization));
        when(routeSpi.getRoute(131L)).thenReturn(route(131L, ResourceScope.ENTERPRISE));
        when(routeSpi.getRoute(132L)).thenReturn(route(132L, ResourceScope.ORGANIZATION));

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(List.of(101L, 102L),
                candidates.stream().map(ApplicationInstanceCandidateVO::id).toList());
    }

    @Test
    void platformApplicationCandidatesIncludePlatformInstances() {
        loginPlatform(OWNER_USER_ID, OWNER_USERNAME);
        BizApplication app = application(ResourceScope.PLATFORM, TenantKind.PLATFORM_TENANT_ID,
                null, OWNER_USERNAME);
        stubScene(app);
        InstanceVO platform = instance(101L, "Platform chat", ResourceScope.PLATFORM,
                TenantKind.PLATFORM_TENANT_ID, ADMIN_USERNAME, 131L);
        when(instanceSpi.listChatInstances(ResourceScope.PLATFORM, null))
                .thenReturn(List.of(platform));
        when(routeSpi.getRoute(131L)).thenReturn(route(131L, ResourceScope.PLATFORM));

        List<ApplicationInstanceCandidateVO> candidates = service.candidates(APP_ID, SCENE_ID);

        assertEquals(List.of(101L),
                candidates.stream().map(ApplicationInstanceCandidateVO::id).toList());
    }

    @Test
    void bindRejectsManualOrdinaryInstanceBinding() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID, Set.of());
        BizApplication app = application(ResourceScope.USER, ENTERPRISE_ID, OWNER_USER_ID, OWNER_USERNAME);
        stubScene(app);

        BizException error = assertThrows(BizException.class,
                () -> service.bind(APP_ID, SCENE_ID, 60L));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
        verify(instanceSpi, never()).getInstanceShared(any());
        verify(bindingMapper, never()).insert(any(BizApplicationInstance.class));
    }

    @Test
    void bindRejectsManualBindingForSharedApplication() {
        login(OWNER_USER_ID, ADMIN_USERNAME, ENTERPRISE_ID,
                Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(ResourceScope.ENTERPRISE, ENTERPRISE_ID, null, ADMIN_USERNAME);
        stubScene(app);

        BizException error = assertThrows(BizException.class,
                () -> service.bind(APP_ID, SCENE_ID, 50L));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
        verify(instanceSpi, never()).getInstanceShared(any());
        verify(bindingMapper, never()).insert(any(BizApplicationInstance.class));
    }

    @Test
    void archiveSceneRemovesBindingAndArchivesSceneInstance() {
        login(OWNER_USER_ID, ADMIN_USERNAME, ENTERPRISE_ID,
                Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplicationInstance binding = new BizApplicationInstance();
        binding.setId(20L);
        binding.setApplicationId(APP_ID);
        binding.setSceneId(SCENE_ID);
        binding.setInstanceId(88L);
        when(bindingMapper.selectList(any())).thenReturn(List.of(binding));

        service.archiveScene(APP_ID, SCENE_ID);

        verify(bindingMapper).deleteById(20L);
        verify(instanceSpi).archiveSceneInstance(88L, APP_ID, SCENE_ID);
    }

    @Test
    void resolveProvisionsSceneOwnedInstanceThroughSceneSpi() {
        login(OWNER_USER_ID, OWNER_USERNAME, ENTERPRISE_ID, Set.of());
        BizApplication app = application(ResourceScope.USER, ENTERPRISE_ID, OWNER_USER_ID, OWNER_USERNAME);
        stubScene(app);
        when(bindingMapper.selectOne(any())).thenReturn(null);
        ModelRouteVO route = route(12L, ResourceScope.USER);
        when(routeSpi.getUserDefaultRoute(OWNER_USERNAME)).thenReturn(route);
        InstanceVO created = instance(90L, "Demo / Scene", ResourceScope.USER,
                ENTERPRISE_ID, OWNER_USERNAME, 12L);
        when(instanceSpi.createSceneInstance(any(), any(), any(), any())).thenReturn(created);
        when(instanceSpi.getInstanceShared(90L)).thenReturn(created);

        ApplicationInstanceVO resolved = service.resolve(APP_ID, SCENE_ID);

        assertEquals(90L, resolved.instanceId());
        verify(instanceSpi).createSceneInstance(any(), org.mockito.ArgumentMatchers.eq(OWNER_USERNAME),
                org.mockito.ArgumentMatchers.eq(APP_ID), org.mockito.ArgumentMatchers.eq(SCENE_ID));
        verify(instanceSpi, never()).createInstance(any());
        verify(instanceSpi, never()).createManagedInstance(any(), any());
    }

    @Test
    void resolveExistingSharedBindingUsesSharedResolver() {
        login(OWNER_USER_ID, ADMIN_USERNAME, ENTERPRISE_ID,
                Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(ResourceScope.ENTERPRISE, ENTERPRISE_ID, null, ADMIN_USERNAME);
        stubScene(app);
        BizApplicationInstance binding = new BizApplicationInstance();
        binding.setId(20L);
        binding.setApplicationId(APP_ID);
        binding.setSceneId(SCENE_ID);
        binding.setOwnerScope(ResourceScope.ENTERPRISE);
        binding.setInstanceId(88L);
        binding.setStatus("ACTIVE");
        when(bindingMapper.selectOne(any())).thenReturn(binding);
        InstanceVO shared = instance(88L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 7L);
        when(instanceSpi.getInstanceShared(88L)).thenReturn(shared);
        when(routeSpi.getRouteForRuntime(7L)).thenReturn(route(7L, ResourceScope.ENTERPRISE));
        when(sharedResourceResolverProvider.getIfAvailable()).thenReturn(sharedResourceResolver);
        when(sharedResourceResolver.resolveSharedInstanceForRuntime(88L))
                .thenReturn(new SharedResourceRef(SharedResourceType.INSTANCE, 88L,
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, ADMIN_USERNAME));

        ApplicationInstanceVO resolved = service.resolve(APP_ID, SCENE_ID);

        assertEquals(88L, resolved.instanceId());
        verify(sharedResourceResolver, atLeastOnce()).resolveSharedInstanceForRuntime(88L);
        verify(instanceSpi).repairSceneInstanceOwnership(88L, APP_ID, SCENE_ID);
        verify(instanceSpi, never()).createInstance(any());
        verify(instanceSpi, never()).createManagedInstance(any(), any());
    }

    @Test
    void repairSceneInstanceRepairsOwnershipAndAppliesTemplate() {
        login(OWNER_USER_ID, ADMIN_USERNAME, ENTERPRISE_ID,
                Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(ResourceScope.ENTERPRISE, ENTERPRISE_ID, null, ADMIN_USERNAME);
        stubScene(app);
        BizApplicationInstance binding = new BizApplicationInstance();
        binding.setId(20L);
        binding.setApplicationId(APP_ID);
        binding.setSceneId(SCENE_ID);
        binding.setOwnerScope(ResourceScope.ENTERPRISE);
        binding.setInstanceId(88L);
        binding.setStatus("ACTIVE");
        binding.setSystemPrompt("You are a helpful assistant");
        when(bindingMapper.selectOne(any())).thenReturn(binding);
        InstanceVO shared = instance(88L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 7L);
        when(instanceSpi.getInstanceShared(88L)).thenReturn(shared);
        when(sharedResourceResolverProvider.getIfAvailable()).thenReturn(sharedResourceResolver);
        when(sharedResourceResolver.resolveSharedInstanceForRuntime(88L))
                .thenReturn(new SharedResourceRef(SharedResourceType.INSTANCE, 88L,
                        ResourceScope.ENTERPRISE, ENTERPRISE_ID, ENTERPRISE_ID, ADMIN_USERNAME));

        var item = service.repair(APP_ID, SCENE_ID);

        assertEquals("REPAIRED", item.status());
        verify(instanceSpi).repairSceneInstanceOwnership(88L, APP_ID, SCENE_ID);
        verify(instanceSpi).updateSystemPrompt(88L, "You are a helpful assistant");
    }

    @Test
    void resolveRejectedWhenSharedResolverDeniesInstance() {
        login(OWNER_USER_ID, ADMIN_USERNAME, ENTERPRISE_ID,
                Set.of(PermissionCodes.APPLICATION_TENANT_MANAGE));
        BizApplication app = application(ResourceScope.ENTERPRISE, ENTERPRISE_ID, null, ADMIN_USERNAME);
        stubScene(app);
        BizApplicationInstance binding = new BizApplicationInstance();
        binding.setId(20L);
        binding.setApplicationId(APP_ID);
        binding.setSceneId(SCENE_ID);
        binding.setOwnerScope(ResourceScope.ENTERPRISE);
        binding.setInstanceId(88L);
        binding.setStatus("ACTIVE");
        when(bindingMapper.selectOne(any())).thenReturn(binding);
        InstanceVO shared = instance(88L, "Enterprise chat", ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ADMIN_USERNAME, 7L);
        when(instanceSpi.getInstanceShared(88L)).thenReturn(shared);
        when(sharedResourceResolverProvider.getIfAvailable()).thenReturn(sharedResourceResolver);
        when(sharedResourceResolver.resolveSharedInstanceForRuntime(88L)).thenReturn(null);
        when(sharedResourceResolver.resolveEnterpriseDefaultRoute(ENTERPRISE_ID)).thenReturn(null);
        when(routeSpi.getTenantDefaultRoute(ENTERPRISE_ID)).thenReturn(null);

        BizException error = assertThrows(BizException.class,
                () -> service.resolve(APP_ID, SCENE_ID));

        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), error.getErrorCode());
        verify(instanceSpi, never()).createInstance(any());
        verify(instanceSpi, never()).createManagedInstance(any(), any());
    }

    private void stubScene(BizApplication app) {
        when(applicationMapper.selectById(APP_ID)).thenReturn(app);
        BizApplicationScene scene = new BizApplicationScene();
        scene.setId(SCENE_ID);
        scene.setApplicationId(APP_ID);
        scene.setSceneType("CHAT");
        when(sceneMapper.selectById(SCENE_ID)).thenReturn(scene);
    }

    private static BizApplication application(String scope, Long tenantId,
                                               Long ownerUserId, String createdBy) {
        BizApplication app = new BizApplication();
        app.setId(APP_ID);
        app.setName("Demo");
        app.setAppKey("demo-app");
        app.setAppType("CUSTOM");
        app.setStatus("ACTIVE");
        app.setOwnerScope(scope);
        app.setTenantId(tenantId);
        app.setOwnerUserId(ownerUserId);
        app.setCreatedBy(createdBy);
        return app;
    }

    private static InstanceVO instance(Long id, String name, String scope, Long tenantId,
                                       String createdBy, Long routeId) {
        InstanceVO instance = new InstanceVO();
        instance.setId(id);
        instance.setName(name);
        instance.setOwnerScope(scope);
        instance.setTenantId(tenantId);
        instance.setCreatedBy(createdBy);
        instance.setModelRouteId(routeId);
        instance.setStatus("ENABLED");
        instance.setInstanceRole("CHAT");
        return instance;
    }

    private static ModelRouteVO route(Long id, String scope) {
        ModelRouteVO route = new ModelRouteVO();
        route.setId(id);
        route.setOwnerScope(scope);
        route.setTenantId(ENTERPRISE_ID);
        route.setCreatedBy(OWNER_USERNAME);
        return route;
    }

    private static void login(Long userId, String username, Long tenantId, Set<String> permissions) {
        AuthContext.setUserId(userId);
        AuthContext.setUsername(username);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(permissions);
        TenantContext.set(tenantId);
        TenantScopeHolder.start(new TenantScope(userId, username, tenantId,
                Set.of(tenantId), false, Set.of(tenantId), true,
                TenantKind.ENTERPRISE, tenantId, "/1/" + tenantId + "/", 1));
    }

    private static void loginOrganization(Long userId, String username) {
        AuthContext.setUserId(userId);
        AuthContext.setUsername(username);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of());
        TenantContext.set(ORGANIZATION_ID);
        TenantScopeHolder.start(new TenantScope(userId, username, ORGANIZATION_ID,
                Set.of(ORGANIZATION_ID), false, Set.of(ORGANIZATION_ID), true,
                TenantKind.ORGANIZATION, ENTERPRISE_ID,
                "/1/" + ENTERPRISE_ID + "/" + ORGANIZATION_ID + "/", 2));
    }

    private static void loginPlatform(Long userId, String username) {
        AuthContext.setUserId(userId);
        AuthContext.setUsername(username);
        AuthContext.setSuperAdmin(false);
        AuthContext.setPermissions(Set.of());
        TenantContext.set(TenantKind.PLATFORM_TENANT_ID);
        TenantScopeHolder.start(new TenantScope(userId, username, TenantKind.PLATFORM_TENANT_ID,
                Set.of(TenantKind.PLATFORM_TENANT_ID), false,
                Set.of(TenantKind.PLATFORM_TENANT_ID), true,
                TenantKind.PLATFORM, null, "/1/", 0));
    }
}
