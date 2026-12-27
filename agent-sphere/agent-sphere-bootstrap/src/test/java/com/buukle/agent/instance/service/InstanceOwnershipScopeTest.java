package com.buukle.agent.instance.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.event.InstanceDeletedEvent;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.instance.domain.AgentInstance;
import com.buukle.agent.instance.dtvo.dto.CreateInstanceDTO;
import com.buukle.agent.instance.dtvo.enums.InstanceEnum;
import com.buukle.agent.instance.dtvo.enums.InstanceRole;
import com.buukle.agent.instance.dtvo.enums.InstanceUsageKind;
import com.buukle.agent.instance.dtvo.vo.InstanceVO;
import com.buukle.agent.instance.repository.InstanceMapper;
import com.buukle.agent.instance.service.converter.InstanceConverter;
import com.buukle.agent.instance.service.impl.InstanceServiceImpl;
import com.buukle.agent.instance.service.impl.ProjectRouterProvisioner;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collection;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class InstanceOwnershipScopeTest {

    private static final Long USER_ID = 1L;
    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORG_ID = 10L;
    private static final Long PLATFORM_ID = TenantKind.PLATFORM_TENANT_ID;
    private static final String ALICE = "alice";
    private static final String BOB = "bob";
    private static final String ENTERPRISE_ADMIN = "enterprise-admin";
    private static final String ORG_ADMIN = "org-admin";
    private static final String IMAGE = "data:image/png;base64,aGVsbG8=";

    @Mock
    private InstanceMapper instanceMapper;
    @Mock
    private RouteSpi routeSpi;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private ProjectRouterProvisioner projectRouterProvisioner;

    private InstanceServiceImpl service;

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentInstance.class);
    }

    @BeforeEach
    void setUp() {
        service = new InstanceServiceImpl(
                new InstanceConverter(), routeSpi, eventPublisher, projectRouterProvisioner);
        ReflectionTestUtils.setField(service, "baseMapper", instanceMapper);
        ReflectionTestUtils.setField(service, "entityClass", AgentInstance.class);
    }

    @AfterEach
    void clearContext() {
        AuthContext.clear();
        TenantScopeHolder.clear();
        TenantContext.clear();
    }

    @Test
    void adminSelfOnlyFalseStillReturnsOnlyOwnPersonalInstances() {
        AuthContext.setUsername("admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        TenantScopeHolder.start(new TenantScope(
                USER_ID, "admin", ENTERPRISE_ID, Set.of(ENTERPRISE_ID, ORG_ID), false,
                Set.of(ENTERPRISE_ID, ORG_ID), true, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                "/1/2/", 1));
        given(instanceMapper.selectPage(any(), any())).willReturn(new Page<>());

        service.pageInstances(1, 10, null, null, null, "ALL", null);

        Wrapper<AgentInstance> wrapper = capturedPageWrapper();
        String sql = wrapper.getSqlSegment();
        Collection<Object> params = params(wrapper);
        assertTrue(sql.contains("owner_scope"));
        assertTrue(sql.contains("created_by"));
        assertTrue(sql.contains("tenant_id"));
        assertTrue(sql.contains("instance_role"));
        assertTrue(params.contains(ResourceScope.USER));
        assertTrue(params.contains("admin"));
        assertTrue(params.contains(ENTERPRISE_ID));
        assertTrue(params.contains(InstanceRole.CHAT.value()));
        assertFalse(params.contains(ResourceScope.ORGANIZATION));
        assertFalse(params.contains(InstanceRole.GROUP_ROUTER.value()));
        assertExcludesApplicationInstanceBusinessType(sql, params);
    }

    @Test
    void personalListFailsClosedWithoutAuthContext() {
        startEnterpriseScope(ALICE);

        assertThrows(BizException.class, () -> service.listInstances(null, null, null));
    }

    @Test
    void listInstancesReturnsOnlyOwnEnabledChatInstancesWithModelRoute() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        given(instanceMapper.selectList(any())).willReturn(List.of());

        service.listInstances(null, null, null);

        Wrapper<AgentInstance> wrapper = capturedListWrapper();
        String sql = wrapper.getSqlSegment();
        Collection<Object> params = params(wrapper);
        assertTrue(sql.contains("owner_scope"));
        assertTrue(sql.contains("created_by"));
        assertTrue(sql.contains("tenant_id"));
        assertTrue(sql.contains("instance_role"));
        assertTrue(sql.contains("status"));
        assertTrue(sql.contains("model_route_id"));
        assertTrue(sql.toLowerCase().contains("is not null"));
        assertTrue(params.contains(ResourceScope.USER));
        assertTrue(params.contains(ALICE));
        assertTrue(params.contains(ENTERPRISE_ID));
        assertTrue(params.contains(InstanceRole.CHAT.value()));
        assertTrue(params.contains(InstanceUsageKind.ASSISTANT.value()));
        assertTrue(params.contains(InstanceEnum.STATUS_ENABLED));
        assertFalse(params.contains(InstanceRole.GROUP_ROUTER.value()));
        assertExcludesApplicationInstanceBusinessType(sql, params);
    }

    @Test
    void listAccessibleChatInstancesMergesPersonalAndEnterpriseWithoutDuplicates() {
        InstanceServiceImpl spy = org.mockito.Mockito.spy(service);
        InstanceVO personal = new InstanceVO();
        personal.setId(20L);
        InstanceVO shared = new InstanceVO();
        shared.setId(123L);
        org.mockito.Mockito.doReturn(List.of(personal, shared))
                .when(spy).listChatInstances(ResourceScope.USER, null);
        org.mockito.Mockito.doReturn(List.of(shared))
                .when(spy).listChatInstances(ResourceScope.ENTERPRISE, null);

        List<InstanceVO> result = spy.listAccessibleChatInstances();

        assertEquals(List.of(20L, 123L), result.stream().map(InstanceVO::getId).toList());
    }

    @Test
    void listChatInstancesExcludesApplicationBusinessType() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        given(instanceMapper.selectList(any())).willReturn(List.of());

        service.listChatInstances(ResourceScope.USER, null);

        Wrapper<AgentInstance> wrapper = capturedListWrapper();
        String sql = wrapper.getSqlSegment();
        Collection<Object> params = params(wrapper);
        assertExcludesApplicationInstanceBusinessType(sql, params);
    }

    @Test
    void listLatestNInstancesAppliesPersonalScope() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        given(instanceMapper.selectList(any())).willReturn(List.of());

        service.listLatestNInstances(5);

        Wrapper<AgentInstance> wrapper = capturedListWrapper();
        String sql = wrapper.getSqlSegment();
        Collection<Object> params = params(wrapper);
        assertTrue(sql.contains("owner_scope"));
        assertTrue(sql.contains("created_by"));
        assertTrue(sql.contains("tenant_id"));
        assertTrue(sql.contains("LIMIT 5"));
        assertTrue(params.contains(ResourceScope.USER));
        assertTrue(params.contains(ALICE));
        assertTrue(params.contains(ENTERPRISE_ID));
        assertTrue(params.contains(InstanceRole.CHAT.value()));
        assertTrue(params.contains(InstanceUsageKind.ASSISTANT.value()));
        assertExcludesApplicationInstanceBusinessType(sql, params);
    }

    @Test
    void listChatInstancesRejectsAnotherUsersPersonalScope() {
        login(ALICE);
        startEnterpriseScope(ALICE);

        assertThrows(BizException.class, () -> service.listChatInstances(ResourceScope.USER, BOB));
    }

    @Test
    void listChatInstancesRejectsOrganizationOwnershipScope() {
        login(ORG_ADMIN);
        startOrganizationScope(ORG_ADMIN);

        assertThrows(BizException.class,
                () -> service.listChatInstances(ResourceScope.ORGANIZATION, null));
    }

    @Test
    void otherUsersPersonalInstanceCannotBeReadOrWritten() {
        AgentInstance personal = instance(60L, ResourceScope.USER, ENTERPRISE_ID, ALICE);
        given(instanceMapper.selectById(60L)).willReturn(personal);
        login(BOB);
        startEnterpriseScope(BOB);

        assertThrows(BizException.class, () -> service.getInstance(60L));
        assertThrows(BizException.class, () -> service.updateInstance(60L, newCreateDto()));
        assertThrows(BizException.class, () -> service.deleteInstance(60L));
        assertThrows(BizException.class, () -> service.setModelRoute(60L, null));
        verify(instanceMapper, never()).updateById(any(AgentInstance.class));
        verify(instanceMapper, never()).deleteById(any(Long.class));
    }

    @Test
    void superAdminCannotReadAnotherUsersPersonalInstance() {
        AgentInstance personal = instance(61L, ResourceScope.USER, ENTERPRISE_ID, ALICE);
        given(instanceMapper.selectById(61L)).willReturn(personal);
        login("root");
        AuthContext.setSuperAdmin(true);
        startEnterpriseScope("root");

        assertThrows(BizException.class, () -> service.getInstance(61L));
    }

    @Test
    void sceneManagedInstanceIsReadOnlyThroughGenericApi() {
        AgentInstance sceneInstance = instance(70L, ResourceScope.USER, ENTERPRISE_ID, ALICE);
        sceneInstance.setUsageKind(InstanceUsageKind.SCENE.value());
        sceneInstance.setManagedApplicationId(9L);
        sceneInstance.setManagedSceneId(10L);
        given(instanceMapper.selectById(70L)).willReturn(sceneInstance);
        login(ALICE);
        startEnterpriseScope(ALICE);

        assertThrows(BizException.class, () -> service.updateInstance(70L, newCreateDto()));
        assertThrows(BizException.class, () -> service.deleteInstance(70L));
        assertThrows(BizException.class, () -> service.setModelRoute(70L, null));
        assertThrows(BizException.class, () -> service.getWritableInstance(70L));
        verify(instanceMapper, never()).updateById(any(AgentInstance.class));
        verify(instanceMapper, never()).deleteById(any(Long.class));
    }

    @Test
    void personalCreateForcesUserScopeTenantAndOwner() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        CreateInstanceDTO dto = newCreateDto();
        dto.setModelRouteId(null);

        service.createInstance(dto);

        ArgumentCaptor<AgentInstance> captor = ArgumentCaptor.forClass(AgentInstance.class);
        verify(instanceMapper).insert(captor.capture());
        AgentInstance saved = captor.getValue();
        assertEquals(ResourceScope.USER, saved.getOwnerScope());
        assertEquals(ENTERPRISE_ID, saved.getTenantId());
        assertEquals(ALICE, saved.getCreatedBy());
        assertEquals(InstanceRole.CHAT.value(), saved.getInstanceRole());
    }

    @Test
    void createSceneInstancePersistsSceneOwnershipMetadataOnInsert() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        CreateInstanceDTO dto = newCreateDto();
        dto.setModelRouteId(null);
        given(instanceMapper.insert(any(AgentInstance.class))).willAnswer(invocation -> {
            AgentInstance entity = invocation.getArgument(0);
            entity.setId(99L);
            return 1;
        });

        InstanceVO vo = service.createSceneInstance(dto, ALICE, 9L, 10L);

        assertEquals(99L, vo.getId());
        ArgumentCaptor<AgentInstance> captor = ArgumentCaptor.forClass(AgentInstance.class);
        verify(instanceMapper).insert(captor.capture());
        AgentInstance saved = captor.getValue();
        assertEquals(InstanceUsageKind.SCENE.value(), saved.getUsageKind());
        assertEquals(9L, saved.getManagedApplicationId());
        assertEquals(10L, saved.getManagedSceneId());
        assertEquals(ResourceScope.USER, saved.getOwnerScope());
        assertEquals(ENTERPRISE_ID, saved.getTenantId());
        assertEquals(ALICE, saved.getCreatedBy());
        verify(instanceMapper, never()).updateById(any(AgentInstance.class));
        verify(instanceMapper, never()).update(any(), any());
    }

    @Test
    void repairSceneInstanceOwnershipUpdatesSceneFields() {
        service.repairSceneInstanceOwnership(70L, 9L, 10L);

        ArgumentCaptor<Wrapper<AgentInstance>> wrapperCaptor = ArgumentCaptor.forClass(Wrapper.class);
        verify(instanceMapper).update(isNull(), wrapperCaptor.capture());
        Wrapper<AgentInstance> wrapper = wrapperCaptor.getValue();
        String sqlSet = ((com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<AgentInstance>) wrapper)
                .getSqlSet();
        assertTrue(sqlSet.contains("usage_kind"));
        assertTrue(sqlSet.contains("managed_application_id"));
        assertTrue(sqlSet.contains("managed_scene_id"));
        Collection<Object> params = params(wrapper);
        assertTrue(params.contains(InstanceUsageKind.SCENE.value()));
        assertTrue(params.contains(9L));
        assertTrue(params.contains(10L));
        assertTrue(wrapper.getSqlSegment().contains("id"));
        assertTrue(params.contains(70L));
    }

    @Test
    void repairSceneInstanceOwnershipIgnoresMissingIds() {
        service.repairSceneInstanceOwnership(null, 9L, 10L);
        service.repairSceneInstanceOwnership(70L, null, 10L);
        service.repairSceneInstanceOwnership(70L, 9L, null);

        verify(instanceMapper, never()).update(any(), any());
    }

    @Test
    void sharedInstanceReadAllowsSameTenantMemberWhileStrictReadStaysPrivate() {
        login("celine");
        TenantScopeHolder.start(new TenantScope(
                USER_ID, "celine", ENTERPRISE_ID, Set.of(ENTERPRISE_ID), true,
                Set.of(ENTERPRISE_ID), true, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                "/1/2/", 1));
        AgentInstance ownerInstance = instance(104L, ResourceScope.USER,
                ENTERPRISE_ID, BOB);
        given(instanceMapper.selectById(104L)).willReturn(ownerInstance);

        InstanceVO shared = service.getInstanceShared(104L);

        assertNotNull(shared);
        assertEquals(104L, shared.getId());
        assertThrows(BizException.class, () -> service.getInstance(104L));
    }

    @Test
    void personalCreateForbidsGroupRouterAndProjectRouter() {
        login(ALICE);
        startEnterpriseScope(ALICE);

        CreateInstanceDTO group = newCreateDto();
        group.setInstanceRole(InstanceRole.GROUP_ROUTER.value());
        assertThrows(BizException.class, () -> service.createInstance(group));

        CreateInstanceDTO project = newCreateDto();
        project.setInstanceRole(InstanceRole.PROJECT_ROUTER.value());
        assertThrows(BizException.class, () -> service.createInstance(project));

        verify(instanceMapper, never()).insert(any(AgentInstance.class));
    }

    @Test
    void personalInstanceCannotBindAnotherUsersRoute() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        ModelRouteVO foreignRoute = route(77L, ResourceScope.USER, ENTERPRISE_ID, BOB);
        given(routeSpi.getRoute(77L)).willReturn(foreignRoute);
        CreateInstanceDTO dto = newCreateDto();
        dto.setModelRouteId(77L);

        assertThrows(BizException.class, () -> service.createInstance(dto));

        verify(instanceMapper, never()).insert(any(AgentInstance.class));
    }

    @Test
    void personalInstanceCanBindOwnPersonalRoute() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        ModelRouteVO ownRoute = route(78L, ResourceScope.USER, ENTERPRISE_ID, ALICE);
        given(routeSpi.getRoute(78L)).willReturn(ownRoute);
        CreateInstanceDTO dto = newCreateDto();
        dto.setModelRouteId(78L);

        service.createInstance(dto);

        ArgumentCaptor<AgentInstance> captor = ArgumentCaptor.forClass(AgentInstance.class);
        verify(instanceMapper).insert(captor.capture());
        assertEquals(78L, captor.getValue().getModelRouteId());
        assertEquals(ResourceScope.USER, captor.getValue().getOwnerScope());
    }

    @Test
    void enterpriseAdminCanCreateSharedGroupRouter() {
        login(ENTERPRISE_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startEnterpriseScope(ENTERPRISE_ADMIN);
        CreateInstanceDTO dto = newCreateDto();
        dto.setOwnerScope(ResourceScope.ENTERPRISE);
        dto.setInstanceRole(InstanceRole.GROUP_ROUTER.value());

        service.createInstance(dto);

        ArgumentCaptor<AgentInstance> captor = ArgumentCaptor.forClass(AgentInstance.class);
        verify(instanceMapper).insert(captor.capture());
        assertEquals(ResourceScope.ENTERPRISE, captor.getValue().getOwnerScope());
        assertEquals(ENTERPRISE_ID, captor.getValue().getTenantId());
        assertEquals(InstanceRole.GROUP_ROUTER.value(), captor.getValue().getInstanceRole());
    }

    @Test
    void sharedCreateRequiresManagementPermission() {
        login(ALICE);
        startEnterpriseScope(ALICE);
        CreateInstanceDTO dto = newCreateDto();
        dto.setOwnerScope(ResourceScope.ENTERPRISE);

        assertThrows(BizException.class, () -> service.createInstance(dto));
        verify(instanceMapper, never()).insert(any(AgentInstance.class));
    }

    @Test
    void organizationAdminCannotWriteInheritedEnterpriseInstance() {
        AgentInstance enterpriseInstance = instance(50L, ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_ADMIN);
        given(instanceMapper.selectById(50L)).willReturn(enterpriseInstance);
        login(ORG_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startOrganizationScope(ORG_ADMIN);

        assertThrows(BizException.class, () -> service.deleteInstance(50L));
        verify(instanceMapper, never()).deleteById(any(Long.class));
    }

    @Test
    void organizationLegacyOwnedInstanceIsNotWritable() {
        AgentInstance orgInstance = instance(51L, ResourceScope.ORGANIZATION, ORG_ID,
                ENTERPRISE_ADMIN);
        given(instanceMapper.selectById(51L)).willReturn(orgInstance);
        login(ORG_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startOrganizationScope(ORG_ADMIN);

        assertThrows(BizException.class, () -> service.deleteInstance(51L));
        verify(instanceMapper, never()).deleteById(any(Long.class));
    }

    @Test
    void organizationCanReadInheritedEnterpriseInstance() {
        AgentInstance enterpriseInstance = instance(52L, ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_ADMIN);
        given(instanceMapper.selectById(52L)).willReturn(enterpriseInstance);
        login("org-member");
        startOrganizationScope("org-member");

        InstanceVO vo = service.getInstance(52L);

        assertNotNull(vo);
        assertEquals(52L, vo.getId());
        assertEquals(ResourceScope.ENTERPRISE, vo.getOwnerScope());
    }

    @Test
    void organizationSharedListInheritsEnterpriseRoot() {
        login(ORG_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startOrganizationScope(ORG_ADMIN);
        given(instanceMapper.selectPage(any(), any())).willReturn(new Page<>());

        service.pageInstances(1, 10, null, null, null, null, ResourceScope.ENTERPRISE);

        Wrapper<AgentInstance> wrapper = capturedPageWrapper();
        Collection<Object> params = params(wrapper);
        assertTrue(wrapper.getSqlSegment().contains("owner_scope"));
        assertTrue(wrapper.getSqlSegment().contains("tenant_id"));
        assertTrue(params.contains(ResourceScope.ENTERPRISE));
        assertTrue(params.contains(ENTERPRISE_ID));
        assertFalse(params.contains(ResourceScope.ORGANIZATION));
        assertFalse(params.contains(ORG_ID));
    }

    @Test
    void organizationSharedListWithoutEnterpriseMetadataFailsClosed() {
        login(ORG_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        TenantScopeHolder.start(new TenantScope(
                USER_ID, ORG_ADMIN, ORG_ID, Set.of(ORG_ID), false, Set.of(ORG_ID)));

        assertThrows(BizException.class,
                () -> service.pageInstances(1, 10, null, null, null, null,
                        ResourceScope.ENTERPRISE));
    }

    @Test
    void organizationScopeCannotBeUsedAsSharedOwnership() {
        login(ORG_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startOrganizationScope(ORG_ADMIN);

        assertThrows(BizException.class,
                () -> service.pageInstances(1, 10, null, null, null, null,
                        ResourceScope.ORGANIZATION));
    }

    @Test
    void sharedListRequiresManagementPermission() {
        login(ALICE);
        startEnterpriseScope(ALICE);

        assertThrows(BizException.class,
                () -> service.pageInstances(1, 10, null, null, null, null,
                        ResourceScope.ENTERPRISE));
    }

    @Test
    void deletingBuiltinGroupRouterInstanceIsRejected() {
        AgentInstance builtin = instance(71L, ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_ADMIN);
        builtin.setInstanceRole(InstanceRole.GROUP_ROUTER.value());
        given(instanceMapper.selectById(71L)).willReturn(builtin);
        login(ENTERPRISE_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startEnterpriseScope(ENTERPRISE_ADMIN);

        assertThrows(BizException.class, () -> service.deleteInstance(71L));

        verify(instanceMapper, never()).deleteById(any(Long.class));
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void deletingBuiltinProjectRouterInstanceIsRejected() {
        AgentInstance builtin = instance(72L, ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_ADMIN);
        builtin.setInstanceRole(InstanceRole.PROJECT_ROUTER.value());
        given(instanceMapper.selectById(72L)).willReturn(builtin);
        login(ENTERPRISE_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startEnterpriseScope(ENTERPRISE_ADMIN);

        assertThrows(BizException.class, () -> service.deleteInstance(72L));

        verify(instanceMapper, never()).deleteById(any(Long.class));
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void batchDeletingBuiltinRouterInstanceIsRejected() {
        AgentInstance builtin = instance(73L, ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_ADMIN);
        builtin.setInstanceRole(InstanceRole.PROJECT_ROUTER.value());
        given(instanceMapper.selectById(73L)).willReturn(builtin);
        login(ENTERPRISE_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startEnterpriseScope(ENTERPRISE_ADMIN);

        assertThrows(BizException.class,
                () -> service.batchDeleteInstances(List.of(73L)));

        verify(instanceMapper, never()).deleteBatchIds(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void enterpriseAdminCanDeleteSharedInstance() {
        AgentInstance enterpriseInstance = instance(70L, ResourceScope.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_ADMIN);
        given(instanceMapper.selectById(70L)).willReturn(enterpriseInstance);
        given(instanceMapper.countAsCurrent(70L)).willReturn(0);
        login(ENTERPRISE_ADMIN);
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        startEnterpriseScope(ENTERPRISE_ADMIN);

        service.deleteInstance(70L);

        verify(instanceMapper).deleteById(70L);
        verify(eventPublisher).publishEvent(any(InstanceDeletedEvent.class));
    }

    @Test
    void platformAdminCanListPlatformSharedInstances() {
        login("platform-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        TenantScopeHolder.start(new TenantScope(
                USER_ID, "platform-admin", PLATFORM_ID, Set.of(PLATFORM_ID), false,
                Set.of(PLATFORM_ID), true, TenantKind.PLATFORM, null, "/1/", 0));
        given(instanceMapper.selectPage(any(), any())).willReturn(new Page<>());

        service.pageInstances(1, 10, null, null, null, null, ResourceScope.PLATFORM);

        Wrapper<AgentInstance> wrapper = capturedPageWrapper();
        String sql = wrapper.getSqlSegment();
        Collection<Object> params = params(wrapper);
        List<String> renderedParams = params.stream().map(String::valueOf).toList();
        assertTrue(sql.contains("owner_scope"));
        assertTrue(sql.contains("tenant_id"));
        assertTrue(renderedParams.contains(ResourceScope.PLATFORM), "rendered=" + renderedParams);
        assertTrue(renderedParams.contains(String.valueOf(PLATFORM_ID)), "rendered=" + renderedParams);
        assertFalse(renderedParams.contains(ResourceScope.ORGANIZATION), "rendered=" + renderedParams);
    }

    @Test
    void platformContextCannotUseEnterpriseSharedScope() {
        login("platform-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.INSTANCE_TENANT));
        TenantScopeHolder.start(new TenantScope(
                USER_ID, "platform-admin", PLATFORM_ID, Set.of(PLATFORM_ID), false,
                Set.of(PLATFORM_ID), true, TenantKind.PLATFORM, null, "/1/", 0));

        assertThrows(BizException.class,
                () -> service.pageInstances(1, 10, null, null, null, null,
                        ResourceScope.ENTERPRISE));
    }

    private static void login(String username) {
        AuthContext.setUsername(username);
    }

    private static void startEnterpriseScope(String username) {
        TenantScopeHolder.start(new TenantScope(
                USER_ID, username, ENTERPRISE_ID, Set.of(ENTERPRISE_ID), false,
                Set.of(ENTERPRISE_ID), true, TenantKind.ENTERPRISE, ENTERPRISE_ID,
                "/1/2/", 1));
    }

    private static void startOrganizationScope(String username) {
        TenantScopeHolder.start(new TenantScope(
                USER_ID, username, ORG_ID, Set.of(ORG_ID), false, Set.of(ORG_ID), true,
                TenantKind.ORGANIZATION, ENTERPRISE_ID, "/1/2/10/", 2));
    }

    private static AgentInstance instance(Long id, String ownerScope, Long tenantId,
                                          String createdBy) {
        AgentInstance instance = new AgentInstance();
        instance.setId(id);
        instance.setName("Instance " + id);
        instance.setOwnerScope(ownerScope);
        instance.setTenantId(tenantId);
        instance.setCreatedBy(createdBy);
        instance.setInstanceRole(InstanceRole.CHAT.value());
        instance.setStatus(InstanceEnum.STATUS_ENABLED);
        return instance;
    }

    private static CreateInstanceDTO newCreateDto() {
        CreateInstanceDTO dto = new CreateInstanceDTO();
        dto.setName("Personal Chat");
        dto.setInstanceRole(InstanceRole.CHAT.value());
        dto.setImage(IMAGE);
        return dto;
    }

    private static ModelRouteVO route(Long id, String ownerScope, Long tenantId, String createdBy) {
        ModelRouteVO route = new ModelRouteVO();
        route.setId(id);
        route.setOwnerScope(ownerScope);
        route.setTenantId(tenantId);
        route.setCreatedBy(createdBy);
        route.setApiKeyConfigured(true);
        return route;
    }

    private Wrapper<AgentInstance> capturedPageWrapper() {
        ArgumentCaptor<Wrapper<AgentInstance>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(instanceMapper).selectPage(any(), captor.capture());
        return captor.getValue();
    }

    private Wrapper<AgentInstance> capturedListWrapper() {
        ArgumentCaptor<Wrapper<AgentInstance>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(instanceMapper).selectList(captor.capture());
        return captor.getValue();
    }

    private static Collection<Object> params(Wrapper<AgentInstance> wrapper) {
        return ((AbstractWrapper<?, ?, ?>) wrapper).getParamNameValuePairs().values();
    }

    private static void assertExcludesApplicationInstanceBusinessType(
            String sql, Collection<Object> params) {
        assertTrue(sql.contains("business_type"), "sql=" + sql);
        assertTrue(sql.toLowerCase().contains("is null"), "sql=" + sql);
        assertTrue(params.contains("APPLICATION"), "params=" + params);
    }
}
