package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.bootstrap.support.TestMaps;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.domain.AgentCompletionsPrompt;
import com.buukle.agent.completions.dtvo.ChatCompletionsResp;
import com.buukle.agent.completions.dtvo.CompletionsInput;
import com.buukle.agent.completions.dtvo.CompletionsVO;
import com.buukle.agent.completions.dtvo.CreateCompletionsDTO;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.CompletionsCallService;
import com.buukle.agent.completions.service.CompletionsPromptService;
import com.buukle.agent.completions.service.impl.CompletionsServiceImpl;
import com.buukle.agent.model.dtvo.dto.complete.ChatCompletionRequestDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteFullVO;
import com.buukle.agent.model.spi.ApiKeySpi;
import com.buukle.agent.runtime.kernel.config.RouteListBuilder;
import com.buukle.agent.runtime.kernel.model.invoke.KernelLlmService;
import com.buukle.agent.runtime.kernel.model.invoke.LlmInteractionMeta;
import com.buukle.agent.sso.spi.CallerAuth;
import com.buukle.agent.sso.spi.ResolvedIdentityVO;
import com.buukle.agent.sso.spi.SsoIdentitySpi;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * Resource-level non-retention toggle: an approved non-retaining completions resource must not
 * persist the call record, and must flag both the provider request and the interaction meta so
 * downstream layers skip interaction persistence and body logging. Retaining resources (the
 * default for every existing consumer) keep the previous behavior.
 */
@ExtendWith(MockitoExtension.class)
class CompletionsNonRetentionTest {

    private static final CallerAuth AUTH = CallerAuth.of("insight-local", "admin", "insight_report_chapter");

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

    @InjectMocks
    CompletionsServiceImpl completionsService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(completionsService, "callTimeout", Duration.ofSeconds(60));
    }

    private void stubIdentity() {
        given(ssoIdentitySpi.resolveByCodeSubject("insight-local", "admin"))
                .willReturn(ResolvedIdentityVO.of(1L, "admin", "Admin"));
    }

    private AgentCompletions resource(Boolean retentionEnabled) {
        AgentCompletions c = new AgentCompletions();
        c.setId(1L);
        c.setStatus("ACTIVE");
        c.setModelRouteId(10L);
        c.setActivePromptId(20L);
        c.setBusinessType("insight_report_chapter");
        c.setRetentionEnabled(retentionEnabled);
        given(completionsMapper.selectOne(any())).willReturn(c);

        AgentCompletionsPrompt prompt = new AgentCompletionsPrompt();
        prompt.setId(20L);
        prompt.setPromptUser("{{input}}");
        given(promptMapper.selectById(20L)).willReturn(prompt);

        ModelRouteFullVO route = new ModelRouteFullVO();
        route.setId(10L);
        route.setApiKeyId(99L);
        route.setCompany("deepseek");
        route.setBaseUrl("https://api.example.com/v1");
        route.setModelName("deepseek-chat");
        given(routeListBuilder.fromRouteId(10L)).willReturn(List.of(route));
        given(apiKeySpi.getApiKeyValue(99L)).willReturn("sk-test");
        return c;
    }

    private void stubSuccess() {
        KernelLlmService.InvokeResult result = new KernelLlmService.InvokeResult();
        result.setSuccess(true);
        result.setContent("{\"ok\":true}");
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong())).willReturn(result);
    }

    @Test
    void execute_nonRetainingResource_shouldSkipCallRecordAndFlagRequestAndMeta() {
        stubIdentity();
        resource(false);
        stubSuccess();

        ChatCompletionsResp resp = completionsService.execute(
                AUTH, CompletionsInput.of(TestMaps.map("instructions", "write", "citation", TestMaps.map())));

        assertEquals("{\"ok\":true}", resp.getContent());
        verifyNoInteractions(completionsCallService);

        ArgumentCaptor<ChatCompletionRequestDTO> reqCaptor = ArgumentCaptor.forClass(ChatCompletionRequestDTO.class);
        ArgumentCaptor<LlmInteractionMeta> metaCaptor = ArgumentCaptor.forClass(LlmInteractionMeta.class);
        verify(llmService).invokeSync(anyString(), anyString(), anyString(), anyString(),
                reqCaptor.capture(), metaCaptor.capture(), anyLong());
        assertTrue(reqCaptor.getValue().isNonRetaining(), "provider request must carry the non-retaining flag");
        assertTrue(metaCaptor.getValue().isNonRetaining(), "interaction meta must carry the non-retaining flag");
    }

    @Test
    void execute_retainingResource_shouldRecordCallAndKeepFlagsFalse() {
        stubIdentity();
        resource(true);
        stubSuccess();

        completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map("instructions", "write")));

        verify(completionsCallService).record(any());
        ArgumentCaptor<ChatCompletionRequestDTO> reqCaptor = ArgumentCaptor.forClass(ChatCompletionRequestDTO.class);
        ArgumentCaptor<LlmInteractionMeta> metaCaptor = ArgumentCaptor.forClass(LlmInteractionMeta.class);
        verify(llmService).invokeSync(anyString(), anyString(), anyString(), anyString(),
                reqCaptor.capture(), metaCaptor.capture(), anyLong());
        assertFalse(reqCaptor.getValue().isNonRetaining());
        assertFalse(metaCaptor.getValue().isNonRetaining());
    }

    @Test
    void execute_nullRetentionFlag_shouldBehaveAsRetaining() {
        stubIdentity();
        resource(null);
        stubSuccess();

        completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map()));

        verify(completionsCallService).record(any());
    }

    @Test
    void execute_nonRetainingResource_llmFailure_shouldThrowWithoutAnyRecord() {
        stubIdentity();
        resource(false);
        KernelLlmService.InvokeResult failed = new KernelLlmService.InvokeResult();
        failed.setSuccess(false);
        failed.setError("upstream 400");
        given(llmService.invokeSync(anyString(), anyString(), anyString(), anyString(),
                any(), any(LlmInteractionMeta.class), anyLong())).willReturn(failed);

        assertThrows(BizException.class,
                () -> completionsService.execute(AUTH, CompletionsInput.of(TestMaps.map())));

        verifyNoInteractions(completionsCallService);
    }

    @Test
    void create_withoutRetentionFlag_shouldDefaultToRetaining() {
        CreateCompletionsDTO dto = new CreateCompletionsDTO();
        dto.setName("legacy consumer");
        dto.setBusinessType("sourcing");

        completionsService.create(dto);

        ArgumentCaptor<AgentCompletions> captor = ArgumentCaptor.forClass(AgentCompletions.class);
        verify(completionsMapper).insert(captor.capture());
        assertEquals(Boolean.TRUE, captor.getValue().getRetentionEnabled(),
                "absent flag must default to TRUE so existing consumers keep retention");
    }

    @Test
    void create_explicitNonRetaining_shouldPersistFalse() {
        CreateCompletionsDTO dto = new CreateCompletionsDTO();
        dto.setName("insight chapter");
        dto.setBusinessType("insight_report_chapter");
        dto.setRetentionEnabled(false);

        completionsService.create(dto);

        ArgumentCaptor<AgentCompletions> captor = ArgumentCaptor.forClass(AgentCompletions.class);
        verify(completionsMapper).insert(captor.capture());
        assertEquals(Boolean.FALSE, captor.getValue().getRetentionEnabled());
    }

    @Test
    void update_withRetentionFlag_shouldOverride() {
        AgentCompletions existing = new AgentCompletions();
        existing.setId(1L);
        existing.setRetentionEnabled(true);
        given(completionsMapper.selectById(1L)).willReturn(existing);
        given(completionsPromptService.listByCompletions(1L)).willReturn(List.of());
        CreateCompletionsDTO dto = new CreateCompletionsDTO();
        dto.setRetentionEnabled(false);

        completionsService.update(1L, dto);

        ArgumentCaptor<AgentCompletions> captor = ArgumentCaptor.forClass(AgentCompletions.class);
        verify(completionsMapper).updateById(captor.capture());
        assertEquals(Boolean.FALSE, captor.getValue().getRetentionEnabled());
    }

    @Test
    void update_withoutRetentionFlag_shouldKeepExistingValue() {
        AgentCompletions existing = new AgentCompletions();
        existing.setId(1L);
        existing.setRetentionEnabled(false);
        given(completionsMapper.selectById(1L)).willReturn(existing);
        given(completionsPromptService.listByCompletions(1L)).willReturn(List.of());
        CreateCompletionsDTO dto = new CreateCompletionsDTO();
        dto.setName("renamed");

        completionsService.update(1L, dto);

        ArgumentCaptor<AgentCompletions> captor = ArgumentCaptor.forClass(AgentCompletions.class);
        verify(completionsMapper).updateById(captor.capture());
        assertEquals(Boolean.FALSE, captor.getValue().getRetentionEnabled(),
                "null flag in update must not silently re-enable retention");
    }

    @Test
    void detail_shouldExposeRetentionEnabled() {
        AgentCompletions existing = new AgentCompletions();
        existing.setId(1L);
        existing.setRetentionEnabled(false);
        given(completionsMapper.selectById(1L)).willReturn(existing);
        given(completionsPromptService.listByCompletions(1L)).willReturn(List.of());

        CompletionsVO vo = completionsService.detail(1L);

        assertEquals(Boolean.FALSE, vo.getRetentionEnabled());
    }
}