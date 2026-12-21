package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.dtvo.CompletionsCallVO;
import com.buukle.agent.completions.dtvo.CompletionsVO;
import com.buukle.agent.completions.dtvo.CreateCompletionsDTO;
import com.buukle.agent.completions.exception.CompletionsErrorCode;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.CompletionsCallService;
import com.buukle.agent.completions.service.CompletionsPromptService;
import com.buukle.agent.completions.service.impl.CompletionsServiceImpl;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.model.spi.RouteSpi;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class CompletionsAdminServiceTest {

    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 5L;
    private static final String ENTERPRISE_PATH = "/1/2/";
    private static final String ORGANIZATION_PATH = "/1/2/5/";

    @Mock
    CompletionsMapper completionsMapper;
    @Mock
    CompletionsPromptMapper promptMapper;
    @Mock
    CompletionsPromptService completionsPromptService;
    @Mock
    CompletionsCallService completionsCallService;
    @Mock
    RouteListBuilder routeListBuilder;
    @Mock
    ApiKeySpi apiKeySpi;
    @Mock
    KernelLlmService llmService;
    @Mock
    SsoIdentitySpi ssoIdentitySpi;
    @Mock
    TenantScopeSpi tenantScopeSpi;
    @Mock
    ExternalTenantResolver externalTenantResolver;
    @Mock
    RouteSpi routeSpi;

    @InjectMocks
    CompletionsServiceImpl completionsService;

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentCompletions.class);
    }

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(completionsService, "callTimeout", Duration.ofSeconds(60));
    }

    @AfterEach
    void tearDown() {
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
    }

    private void startEnterpriseAdmin(String permission) {
        AuthContext.setUserId(10L);
        AuthContext.setUsername("enterprise-admin");
        AuthContext.setPermissions(Set.of(permission));
        TenantScopeHolder.start(TenantScope.tenantOnly(
                ENTERPRISE_ID, "enterprise-admin", TenantKind.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_PATH, 1));
        TenantContext.set(ENTERPRISE_ID);
    }

    private void startOrganizationAdmin(String permission) {
        AuthContext.setUserId(20L);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(permission));
        TenantScopeHolder.start(TenantScope.tenantOnly(
                ORGANIZATION_ID, "org-admin", TenantKind.ORGANIZATION,
                ENTERPRISE_ID, ORGANIZATION_PATH, 2));
        TenantContext.set(ORGANIZATION_ID);
    }

    private AgentCompletions completion(long id, String businessType, long routeId) {
        AgentCompletions c = new AgentCompletions();
        c.setId(id);
        c.setName("Resume parse");
        c.setBusinessType(businessType);
        c.setModelRouteId(routeId);
        c.setStatus("ACTIVE");
        c.setOwnerScope(ResourceScope.ENTERPRISE);
        c.setTenantId(ENTERPRISE_ID);
        return c;
    }

    private void stubEnterpriseRoute(long routeId) {
        ModelRouteVO route = new ModelRouteVO();
        route.setId(routeId);
        route.setTenantId(ENTERPRISE_ID);
        route.setOwnerScope(ResourceScope.ENTERPRISE);
        given(routeSpi.getRoute(routeId)).willReturn(route);
    }

    private CreateCompletionsDTO createDto(String businessType, Long routeId) {
        CreateCompletionsDTO dto = new CreateCompletionsDTO();
        dto.setName("Resume parse");
        dto.setBusinessType(businessType);
        dto.setModelRouteId(routeId);
        return dto;
    }

    @Test
    void create_enterpriseAdmin_setsEnterpriseScopeAndRootTenant() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_CREATE);
        given(completionsMapper.selectCount(any())).willReturn(0L);
        stubEnterpriseRoute(10L);
        given(completionsMapper.insert(any(AgentCompletions.class))).willAnswer(inv -> {
            inv.<AgentCompletions>getArgument(0).setId(7L);
            return 1;
        });

        CompletionsVO vo = completionsService.create(createDto("resume_parse", 10L));

        assertEquals(7L, vo.getId());
        assertEquals(ResourceScope.ENTERPRISE, vo.getOwnerScope());
        assertEquals(ENTERPRISE_ID, vo.getTenantId());
        ArgumentCaptor<AgentCompletions> captor = ArgumentCaptor.forClass(AgentCompletions.class);
        verify(completionsMapper).insert(captor.capture());
        assertEquals(ResourceScope.ENTERPRISE, captor.getValue().getOwnerScope());
        assertEquals(ENTERPRISE_ID, captor.getValue().getTenantId());
        assertEquals("resume_parse", captor.getValue().getBusinessType());
    }

    @Test
    void create_businessTypeConflict_shouldBeRejected() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_CREATE);
        given(completionsMapper.selectCount(any())).willReturn(1L);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.create(createDto("resume_parse", 10L)));

        assertEquals(CompletionsErrorCode.BUSINESS_TYPE_CONFLICT.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).insert(any(AgentCompletions.class));
    }

    @Test
    void create_personalRoute_shouldBeRejected() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_CREATE);
        given(completionsMapper.selectCount(any())).willReturn(0L);
        ModelRouteVO personal = new ModelRouteVO();
        personal.setId(10L);
        personal.setTenantId(ENTERPRISE_ID);
        personal.setOwnerScope(ResourceScope.USER);
        given(routeSpi.getRoute(10L)).willReturn(personal);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.create(createDto("resume_parse", 10L)));

        assertEquals(CompletionsErrorCode.MODEL_ROUTE_NOT_ENTERPRISE_SHARED.getCode(),
                ex.getErrorCode());
        verify(completionsMapper, never()).insert(any(AgentCompletions.class));
    }

    @Test
    void create_ordinaryUser_shouldBeRejected() {
        AuthContext.setUserId(30L);
        AuthContext.setUsername("ordinary");
        AuthContext.setPermissions(Set.of());
        TenantScopeHolder.start(TenantScope.tenantOnly(
                ENTERPRISE_ID, "ordinary", TenantKind.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_PATH, 1));

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.create(createDto("resume_parse", 10L)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).insert(any(AgentCompletions.class));
    }

    @Test
    void create_organizationAdmin_shouldBeReadOnly() {
        startOrganizationAdmin(PermissionCodes.ADMIN_COMPLETIONS_CREATE);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.create(createDto("resume_parse", 10L)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).insert(any(AgentCompletions.class));
    }

    @Test
    void create_platformContext_shouldBeRejected() {
        AuthContext.setUserId(1L);
        AuthContext.setUsername("platform-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.ADMIN_COMPLETIONS_CREATE));
        TenantScopeHolder.start(TenantScope.tenantOnly(
                1L, "platform-admin", TenantKind.PLATFORM, null, "/1/", 0));

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.create(createDto("resume_parse", 10L)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).insert(any(AgentCompletions.class));
    }

    @Test
    void create_platformProvisioningAdmin_shouldBeAllowedInEnterpriseContext() {
        AuthContext.setUserId(1L);
        AuthContext.setUsername("platform-admin");
        AuthContext.setPermissions(Set.of(PermissionCodes.ADMIN_ENTERPRISE_CREATE));
        TenantScopeHolder.start(TenantScope.tenantOnly(
                ENTERPRISE_ID, "platform-admin", TenantKind.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_PATH, 1));
        given(completionsMapper.selectCount(any())).willReturn(0L);
        stubEnterpriseRoute(10L);
        given(completionsMapper.insert(any(AgentCompletions.class))).willAnswer(inv -> {
            inv.<AgentCompletions>getArgument(0).setId(8L);
            return 1;
        });

        CompletionsVO vo = completionsService.create(createDto("resume_parse", 10L));

        assertEquals(8L, vo.getId());
        verify(completionsMapper).insert(any(AgentCompletions.class));
    }

    @Test
    void create_internalSystemContext_shouldBeAllowedForProvisioning() {
        AuthContext.clear();
        TenantScopeHolder.start(TenantScope.tenantOnly(
                ENTERPRISE_ID, "system", TenantKind.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_PATH, 1));
        given(completionsMapper.selectCount(any())).willReturn(0L);
        stubEnterpriseRoute(10L);
        given(completionsMapper.insert(any(AgentCompletions.class))).willAnswer(inv -> {
            inv.<AgentCompletions>getArgument(0).setId(9L);
            return 1;
        });

        CompletionsVO vo = completionsService.create(createDto("resume_parse", 10L));

        assertEquals(9L, vo.getId());
        verify(completionsMapper).insert(any(AgentCompletions.class));
    }

    @Test
    void update_businessTypeChanged_checksEnterpriseUniqueness() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        given(completionsMapper.selectOne(any()))
                .willReturn(completion(1L, "resume_parse", 10L));
        given(completionsMapper.selectCount(any())).willReturn(0L);
        stubEnterpriseRoute(20L);
        given(completionsPromptService.listByCompletions(1L)).willReturn(List.of());
        CreateCompletionsDTO dto = createDto("five_dim_match", 20L);

        CompletionsVO vo = completionsService.update(1L, dto);

        assertEquals("five_dim_match", vo.getBusinessType());
        assertEquals(20L, vo.getModelRouteId());
        assertEquals(ResourceScope.ENTERPRISE, vo.getOwnerScope());
        verify(completionsMapper).updateById(any(AgentCompletions.class));
    }

    @Test
    void update_businessTypeChanged_duplicateShouldBeRejected() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        given(completionsMapper.selectOne(any()))
                .willReturn(completion(1L, "resume_parse", 10L));
        given(completionsMapper.selectCount(any())).willReturn(1L);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.update(1L, createDto("outreach", null)));

        assertEquals(CompletionsErrorCode.BUSINESS_TYPE_CONFLICT.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).updateById(any(AgentCompletions.class));
    }

    @Test
    void update_sameBusinessType_skipsUniquenessCheck() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        given(completionsMapper.selectOne(any()))
                .willReturn(completion(1L, "resume_parse", 10L));
        given(completionsPromptService.listByCompletions(1L)).willReturn(List.of());

        completionsService.update(1L, createDto("resume_parse", null));

        verify(completionsMapper, never()).selectCount(any());
        verify(completionsMapper).updateById(any(AgentCompletions.class));
    }

    @Test
    void update_organizationAdmin_shouldBeReadOnly() {
        startOrganizationAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.update(1L, createDto("resume_parse", null)));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).selectOne(any());
        verify(completionsMapper, never()).updateById(any(AgentCompletions.class));
    }

    @Test
    void delete_enterpriseAdmin_logicallyDeletesCompletion() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_DELETE);
        given(completionsMapper.selectOne(any()))
                .willReturn(completion(1L, "resume_parse", 10L));

        completionsService.delete(1L);

        verify(completionsMapper).deleteById(1L);
    }

    @Test
    void delete_otherEnterpriseCompletion_shouldThrowNotFound() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_DELETE);
        given(completionsMapper.selectOne(any())).willReturn(null);

        BizException ex = assertThrows(BizException.class, () -> completionsService.delete(1L));

        assertEquals(CompletionsErrorCode.COMPLETIONS_NOT_FOUND.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).deleteById(any(Long.class));
    }

    @Test
    void list_organizationContext_readsEnterpriseRootOnly() {
        startOrganizationAdmin(PermissionCodes.ADMIN_COMPLETIONS_READ);
        Page<AgentCompletions> page = new Page<>(1, 10);
        page.setRecords(List.of(completion(1L, "resume_parse", 10L)));
        page.setTotal(1);
        given(completionsMapper.selectPage(any(), any())).willReturn(page);
        given(tenantScopeSpi.findTenantName(ENTERPRISE_ID)).willReturn("Acme");

        Page<CompletionsVO> result = completionsService.list(null, null, null, 1, 10);

        assertEquals(1, result.getRecords().size());
        assertEquals(ResourceScope.ENTERPRISE, result.getRecords().get(0).getOwnerScope());
        assertEquals(ENTERPRISE_ID, result.getRecords().get(0).getTenantId());
        @SuppressWarnings("unchecked")
        ArgumentCaptor<LambdaQueryWrapper<AgentCompletions>> wrapperCaptor =
                ArgumentCaptor.forClass(LambdaQueryWrapper.class);
        verify(completionsMapper).selectPage(any(), wrapperCaptor.capture());
        LambdaQueryWrapper<AgentCompletions> wrapper = wrapperCaptor.getValue();
        String sql = wrapper.getSqlSegment();
        assertTrue(sql.contains("tenant_id"));
        assertTrue(sql.contains("owner_scope"));
        var params = wrapper.getParamNameValuePairs().values();
        assertTrue(params.contains(ENTERPRISE_ID));
        assertTrue(params.contains(ResourceScope.ENTERPRISE));
    }

    @Test
    void detail_organizationContext_readsEnterpriseRootCompletion() {
        startOrganizationAdmin(PermissionCodes.ADMIN_COMPLETIONS_READ);
        given(completionsMapper.selectOne(any()))
                .willReturn(completion(1L, "resume_parse", 10L));
        given(completionsPromptService.listByCompletions(1L)).willReturn(List.of());

        CompletionsVO vo = completionsService.detail(1L);

        assertNotNull(vo);
        assertEquals(ResourceScope.ENTERPRISE, vo.getOwnerScope());
        assertEquals(ENTERPRISE_ID, vo.getTenantId());
    }

    @Test
    void detail_otherEnterpriseCompletion_shouldThrowNotFound() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_READ);
        given(completionsMapper.selectOne(any())).willReturn(null);

        BizException ex = assertThrows(BizException.class, () -> completionsService.detail(99L));

        assertEquals(CompletionsErrorCode.COMPLETIONS_NOT_FOUND.getCode(), ex.getErrorCode());
    }

    @Test
    void listCalls_readsCallsAcrossEnterpriseSubtree() {
        startOrganizationAdmin(PermissionCodes.ADMIN_COMPLETIONS_READ);
        given(completionsMapper.selectOne(any()))
                .willReturn(completion(1L, "resume_parse", 10L));
        given(tenantScopeSpi.subtreeIds(ENTERPRISE_ID))
                .willReturn(Set.of(ENTERPRISE_ID, ORGANIZATION_ID));
        Page<CompletionsCallVO> page = new Page<>(1, 10);
        page.setRecords(List.of());
        given(completionsCallService.pageByCompletions(
                org.mockito.ArgumentMatchers.eq(1L),
                org.mockito.ArgumentMatchers.eq(Set.of(ENTERPRISE_ID, ORGANIZATION_ID)),
                org.mockito.ArgumentMatchers.eq(1),
                org.mockito.ArgumentMatchers.eq(10))).willReturn(page);

        Page<CompletionsCallVO> result = completionsService.listCalls(1L, 1, 10);

        assertEquals(0, result.getTotal());
        verify(completionsCallService).pageByCompletions(
                1L, Set.of(ENTERPRISE_ID, ORGANIZATION_ID), 1, 10);
    }

    @Test
    void listCalls_otherEnterpriseCompletion_shouldThrowNotFound() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_READ);
        given(completionsMapper.selectOne(any())).willReturn(null);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.listCalls(99L, 1, 10));

        assertEquals(CompletionsErrorCode.COMPLETIONS_NOT_FOUND.getCode(), ex.getErrorCode());
        verify(completionsCallService, never()).pageByCompletions(
                any(), any(), anyInt(), anyInt());
    }
}
