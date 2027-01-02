package com.buukle.agent.bootstrap.controller;


import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.admin.spi.TenantScopeSpi;
import com.buukle.agent.bootstrap.support.TestMaps;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.common.resource.ExternalTenantContext;
import com.buukle.agent.common.resource.ExternalTenantResolver;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.domain.AgentCompletionsCall;
import com.buukle.agent.completions.domain.AgentCompletionsPrompt;
import com.buukle.agent.completions.dtvo.ChatCompletionsResp;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.completions.exception.CompletionsErrorCode;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.CompletionsCallService;
import com.buukle.agent.completions.service.CompletionsPromptService;
import com.buukle.agent.completions.service.impl.CompletionsServiceImpl;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.model.spi.RouteSpi;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionMeta;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.sso.spi.ResolvedIdentityVO;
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
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class CompletionsServiceTest {

    private static final CallerAuth AUTH = CallerAuth.of("bole", "elvin", "sourcing");
    private static final String PROVIDER_CODE = "bole";
    private static final String TENANT_CODE = "acme";
    private static final Long ENTERPRISE_ID = 2L;
    private static final Long ORGANIZATION_ID = 5L;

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
    com.buukle.agent.completions.service.impl.VisionCalls visionCalls;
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
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentCompletionsPrompt.class);
    }

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(completionsService, "callTimeout", Duration.ofSeconds(60));
        given(ssoIdentitySpi.resolveByCodeSubject("bole", "elvin"))
                .willReturn(ResolvedIdentityVO.of(1L, "elvin", "Elvin"));
        lenient().when(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .thenReturn(new ExternalTenantContext(
                        ENTERPRISE_ID, TENANT_CODE, "Acme", "ENTERPRISE", ENTERPRISE_ID));
    }

    @AfterEach
    void tearDown() {
        TenantScopeHolder.clear();
        TenantContext.clear();
    }

    private void stubCompletions(AgentCompletions c) {
        c.setBusinessType("sourcing");
        c.setOwnerScope(ResourceScope.ENTERPRISE);
        c.setTenantId(ENTERPRISE_ID);
        given(completionsMapper.selectOne(any())).willReturn(c);
    }

    private ModelRouteFullVO route() {
        ModelRouteFullVO route = new ModelRouteFullVO();
        route.setId(10L);
        route.setApiKeyId(99L);
        route.setCompany("openai");
        route.setBaseUrl("https://api.example.com/v1");
        route.setModelName("gpt-4o");
        given(routeListBuilder.fromRouteId(10L)).willReturn(List.of(route));
        given(apiKeySpi.getApiKeyValue(99L)).willReturn("sk-test");
        return route;
    }

    private ModelRouteFullVO fullRoute(long id, String company, String model) {
        ModelRouteFullVO route = new ModelRouteFullVO();
        route.setId(id);
        route.setApiKeyId(99L);
        route.setCompany(company);
        route.setBaseUrl("https://" + company + ".example.com");
        route.setModelName(model);
        return route;
    }

    private void stubEnterpriseRoute(Long routeId) {
        ModelRouteVO route = new ModelRouteVO();
        route.setId(routeId);
        route.setTenantId(ENTERPRISE_ID);
        route.setOwnerScope(ResourceScope.ENTERPRISE);
        given(routeSpi.getRoute(routeId)).willReturn(route);
    }

    private void stubPrompt(AgentCompletionsPrompt prompt) {
        given(promptMapper.selectOne(any())).willReturn(prompt);
    }

    private AgentCompletionsPrompt prompt(long id, String userPrompt) {
        AgentCompletionsPrompt prompt = new AgentCompletionsPrompt();
        prompt.setId(id);
        prompt.setTenantId(ENTERPRISE_ID);
        prompt.setPromptUser(userPrompt);
        return prompt;
    }

    @Test
    void execute_success_shouldReturnContentAndRecordCall() {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        stubCompletions(c);
        stubPrompt(prompt(20L, "Hello {{name}}, input: {{input}}"));
        stubEnterpriseRoute(10L);

        route();
        KernelLlmService.InvokeResult result = new KernelLlmService.InvokeResult();
        result.setSuccess(true);
        result.setContent("processed");
        result.setUsage(json(TestMaps.map("total_tokens", 42)));
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong())).willReturn(result);

        ChatCompletionsResp resp = completionsService.execute(
                AUTH, CompletionsInput.of(TestMaps.map("name", "Alice", "input", "order 123")));

        assertNotNull(resp);
        assertEquals("processed", resp.getContent());
        assertEquals("gpt-4o", resp.getModel());
        assertEquals(TestMaps.map("total_tokens", 42), resp.getUsage());

        verify(externalTenantResolver).resolveForCaller(PROVIDER_CODE, 1L);
        ArgumentCaptor<AgentCompletionsCall> callCaptor = ArgumentCaptor.forClass(AgentCompletionsCall.class);
        verify(completionsCallService).record(callCaptor.capture());
        AgentCompletionsCall call = callCaptor.getValue();
        assertEquals(1L, call.getCompletionsId());
        assertEquals(20L, call.getPromptId());
        assertEquals("processed", call.getOutput());
        assertEquals("SUCCESS", call.getStatus());
        assertEquals("elvin", call.getCaller());
        assertEquals(ENTERPRISE_ID, call.getCallerTenantId());
        assertEquals(ENTERPRISE_ID, call.getTenantId());
    }

    @Test
    void execute_shouldQueryEnterpriseUniqueCompletionsWithoutCreatedBy() {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        stubCompletions(c);
        stubPrompt(prompt(20L, "{{input}}"));
        stubEnterpriseRoute(10L);
        route();
        KernelLlmService.InvokeResult result = new KernelLlmService.InvokeResult();
        result.setSuccess(true);
        result.setContent("ok");
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong())).willReturn(result);

        completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map()));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<LambdaQueryWrapper<AgentCompletions>> wrapperCaptor =
                ArgumentCaptor.forClass(LambdaQueryWrapper.class);
        verify(completionsMapper).selectOne(wrapperCaptor.capture());
        String sql = wrapperCaptor.getValue().getSqlSegment();
        assertTrue(sql.contains("tenant_id"));
        assertTrue(sql.contains("owner_scope"));
        assertTrue(sql.contains("business_type"));
        assertTrue(sql.contains("status"));
        assertFalse(sql.contains("created_by"));
        Collection<Object> params = wrapperCaptor.getValue().getParamNameValuePairs().values();
        assertTrue(params.contains(ENTERPRISE_ID));
        assertTrue(params.contains(ResourceScope.ENTERPRISE));
        assertTrue(params.contains("sourcing"));
        assertTrue(params.contains("ACTIVE"));
    }

    @Test
    void execute_unavailableProviderTenant_shouldThrowParamInvalid() {
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L)).willReturn(null);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).selectOne(any());
    }

    @Test
    void execute_unknownOrDisabledProvider_shouldThrow() {
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .willThrow(new BizException(CommonErrorCode.PARAM_INVALID,
                        "Identity provider is not found, disabled, or unbound to a tenant: bole"));

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));
        assertEquals(CommonErrorCode.PARAM_INVALID.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).selectOne(any());
    }

    @Test
    void execute_nonMemberTenant_shouldThrowForbidden() {
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .willThrow(new BizException(CommonErrorCode.FORBIDDEN,
                        "Caller is not an active member of tenant: acme"));

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));
        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(completionsMapper, never()).selectOne(any());
    }

    @Test
    void execute_orgTenant_shouldUseEnterpriseRootForLookupAndExecutionTenantForCall() {
        given(externalTenantResolver.resolveForCaller(PROVIDER_CODE, 1L))
                .willReturn(new ExternalTenantContext(
                        ORGANIZATION_ID, "org-a", "Org A", "ORGANIZATION", ENTERPRISE_ID));
        given(tenantScopeSpi.ancestorTenantIds(ORGANIZATION_ID))
                .willReturn(List.of(ORGANIZATION_ID, ENTERPRISE_ID, 1L));

        AgentCompletions c = new AgentCompletions();
        c.setId(3L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        stubCompletions(c);
        stubPrompt(prompt(20L, "{{input}}"));
        stubEnterpriseRoute(10L);
        given(routeListBuilder.fromRouteId(10L))
                .willReturn(List.of(fullRoute(10L, "openai", "gpt-4o")));
        KernelLlmService.InvokeResult result = new KernelLlmService.InvokeResult();
        result.setSuccess(true);
        result.setContent("ok");
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong())).willReturn(result);
        AtomicReference<TenantScope> scopeAtExecution = new AtomicReference<>();
        AtomicReference<Long> tenantContextAtExecution = new AtomicReference<>();
        doAnswer(inv -> {
            scopeAtExecution.set(TenantScopeHolder.get());
            tenantContextAtExecution.set(TenantContext.get());
            return "sk-test";
        }).when(apiKeySpi).getApiKeyValue(99L);

        completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map()));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<LambdaQueryWrapper<AgentCompletions>> wrapperCaptor =
                ArgumentCaptor.forClass(LambdaQueryWrapper.class);
        verify(completionsMapper).selectOne(wrapperCaptor.capture());
        LambdaQueryWrapper<AgentCompletions> wrapper = wrapperCaptor.getValue();
        assertTrue(wrapper.getSqlSegment().contains("tenant_id"));
        assertTrue(wrapper.getParamNameValuePairs().values().contains(ENTERPRISE_ID));
        assertFalse(wrapper.getParamNameValuePairs().values().contains(ORGANIZATION_ID));

        ArgumentCaptor<AgentCompletionsCall> callCaptor = ArgumentCaptor.forClass(AgentCompletionsCall.class);
        verify(completionsCallService).record(callCaptor.capture());
        assertEquals(ORGANIZATION_ID, callCaptor.getValue().getTenantId());
        assertEquals(ORGANIZATION_ID, callCaptor.getValue().getCallerTenantId());

        TenantScope executionScope = scopeAtExecution.get();
        assertNotNull(executionScope);
        assertEquals(ORGANIZATION_ID, executionScope.currentTenantId());
        assertEquals("ORGANIZATION", executionScope.tenantKind());
        assertEquals(ENTERPRISE_ID, executionScope.rootEnterpriseId());
        assertEquals("/1/2/5/", executionScope.path());
        assertEquals(2, executionScope.depth());
        assertEquals(ORGANIZATION_ID, tenantContextAtExecution.get());
    }

    @Test
    void execute_noCompletionsForBusinessType_shouldThrow() {
        given(completionsMapper.selectOne(any())).willReturn(null);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));
        assertEquals(CompletionsErrorCode.COMPLETIONS_NOT_FOUND.getCode(), ex.getErrorCode());
    }

    @Test
    void execute_invalidIdentity_shouldThrow() {
        given(ssoIdentitySpi.resolveByCodeSubject("bole", "elvin")).willReturn(null);

        assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));
        verify(externalTenantResolver, never()).resolveForCaller(any(), any());
    }

    @Test
    void execute_personalRoute_shouldBeRejected() {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        stubCompletions(c);
        stubPrompt(prompt(20L, "{{input}}"));
        ModelRouteVO personal = new ModelRouteVO();
        personal.setId(10L);
        personal.setTenantId(ENTERPRISE_ID);
        personal.setOwnerScope(ResourceScope.USER);
        given(routeSpi.getRoute(10L)).willReturn(personal);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));

        assertEquals(CompletionsErrorCode.MODEL_ROUTE_NOT_ENTERPRISE_SHARED.getCode(),
                ex.getErrorCode());
        verify(llmService, never()).invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong());
        verify(completionsCallService, never()).record(any());
    }

    @Test
    void execute_routeFromAnotherEnterprise_shouldBeRejected() {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        stubCompletions(c);
        stubPrompt(prompt(20L, "{{input}}"));
        ModelRouteVO foreign = new ModelRouteVO();
        foreign.setId(10L);
        foreign.setTenantId(99L);
        foreign.setOwnerScope(ResourceScope.ENTERPRISE);
        given(routeSpi.getRoute(10L)).willReturn(foreign);

        BizException ex = assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));
        assertEquals(CompletionsErrorCode.MODEL_ROUTE_NOT_ENTERPRISE_SHARED.getCode(),
                ex.getErrorCode());
    }

    @Test
    void execute_routeFailThenFallback_shouldSucceedWithSecondRoute() {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        stubCompletions(c);
        stubPrompt(prompt(20L, "{{input}}"));
        stubEnterpriseRoute(10L);
        stubEnterpriseRoute(11L);

        ModelRouteFullVO routeA = fullRoute(10L, "openai", "gpt-4o");
        ModelRouteFullVO routeB = fullRoute(11L, "anthropic", "claude-3-5");
        given(routeListBuilder.fromRouteId(10L)).willReturn(List.of(routeA, routeB));
        given(apiKeySpi.getApiKeyValue(99L)).willReturn("sk-test");

        KernelLlmService.InvokeResult failed = new KernelLlmService.InvokeResult();
        failed.setSuccess(false);
        failed.setError("rate limited");
        KernelLlmService.InvokeResult ok = new KernelLlmService.InvokeResult();
        ok.setSuccess(true);
        ok.setContent("fallback ok");
        ok.setUsage(json(TestMaps.map("total_tokens", 10)));
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong())).willReturn(failed, ok);

        ChatCompletionsResp resp = completionsService.execute(
                AUTH, CompletionsInput.of(TestMaps.map()));

        assertEquals("fallback ok", resp.getContent());
        assertEquals("claude-3-5", resp.getModel());
    }

    @Test
    void execute_invokeSyncThrows_shouldFallbackToNextRoute() {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        stubCompletions(c);
        stubPrompt(prompt(20L, "{{input}}"));
        stubEnterpriseRoute(10L);
        stubEnterpriseRoute(11L);

        ModelRouteFullVO routeA = fullRoute(10L, "openai", "gpt-4o");
        ModelRouteFullVO routeB = fullRoute(11L, "anthropic", "claude-3-5");
        given(routeListBuilder.fromRouteId(10L)).willReturn(List.of(routeA, routeB));
        given(apiKeySpi.getApiKeyValue(99L)).willReturn("sk-test");

        KernelLlmService.InvokeResult ok = new KernelLlmService.InvokeResult();
        ok.setSuccess(true);
        ok.setContent("second route ok");
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong()))
                .willThrow(new RuntimeException("connection refused"))
                .willReturn(ok);

        ChatCompletionsResp resp = completionsService.execute(
                AUTH, CompletionsInput.of(TestMaps.map()));

        assertEquals("second route ok", resp.getContent());
        assertEquals("claude-3-5", resp.getModel());
    }

    @Test
    void execute_configShouldMapToRequestParams() {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        c.setConfig("{\"temperature\":0.3,\"thinking\":false,\"max_tokens\":1024}");
        stubCompletions(c);
        stubPrompt(prompt(20L, "{{input}}"));
        stubEnterpriseRoute(10L);
        route();

        KernelLlmService.InvokeResult result = new KernelLlmService.InvokeResult();
        result.setSuccess(true);
        result.setContent("ok");
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong())).willReturn(result);

        completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map()));

        ArgumentCaptor<ChatCompletionRequestDTO> reqCaptor = ArgumentCaptor.forClass(ChatCompletionRequestDTO.class);
        verify(llmService).invokeSync(anyString(), anyString(), anyString(), anyString(),
                reqCaptor.capture(), any(LlmInteractionMeta.class), anyLong());
        ChatCompletionRequestDTO req = reqCaptor.getValue();
        assertEquals(0.3, req.getTemperature());
        assertEquals(1024, req.getMaxTokens());
        assertEquals("disabled", req.getThinking().getType());
    }

    private static com.fasterxml.jackson.databind.JsonNode json(Map<String, Object> value) {
        return new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(value);
    }
}
