package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.buukle.agent.common.constant.PermissionCodes;
import com.buukle.agent.common.constant.ResourceScope;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.AuthContext;
import com.buukle.agent.common.context.TenantContext;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.domain.AgentCompletionsPrompt;
import com.buukle.agent.completions.dtvo.CompletionsPromptVO;
import com.buukle.agent.completions.dtvo.CreatePromptDTO;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.impl.CompletionsPromptServiceImpl;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class CompletionsPromptServiceTest {

    private static final Long ENTERPRISE_ID = 9L;
    private static final Long ORGANIZATION_ID = 10L;
    private static final String ENTERPRISE_PATH = "/1/9/";
    private static final String ORGANIZATION_PATH = "/1/9/10/";

    @Mock
    CompletionsMapper completionsMapper;
    @Mock
    CompletionsPromptMapper promptMapper;

    @InjectMocks
    CompletionsPromptServiceImpl promptService;

    @BeforeAll
    static void initTableInfo() {
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentCompletions.class);
        TableInfoHelper.initTableInfo(
                new MapperBuilderAssistant(new MybatisConfiguration(), ""), AgentCompletionsPrompt.class);
    }

    @AfterEach
    void tearDown() {
        TenantScopeHolder.clear();
        TenantContext.clear();
        AuthContext.clear();
    }

    private void startEnterpriseAdmin(String permission) {
        AuthContext.setUserId(1L);
        AuthContext.setUsername("admin");
        AuthContext.setPermissions(Set.of(permission));
        TenantScope scope = TenantScope.tenantOnly(
                ENTERPRISE_ID, "admin", TenantKind.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_PATH, 1);
        TenantScopeHolder.start(scope);
        TenantContext.set(ENTERPRISE_ID);
    }

    private void startOrganizationAdmin(String permission) {
        AuthContext.setUserId(2L);
        AuthContext.setUsername("org-admin");
        AuthContext.setPermissions(Set.of(permission));
        TenantScope scope = TenantScope.tenantOnly(
                ORGANIZATION_ID, "org-admin", TenantKind.ORGANIZATION,
                ENTERPRISE_ID, ORGANIZATION_PATH, 2);
        TenantScopeHolder.start(scope);
        TenantContext.set(ORGANIZATION_ID);
    }

    private AgentCompletions completion() {
        AgentCompletions completion = new AgentCompletions();
        completion.setId(1L);
        completion.setTenantId(ENTERPRISE_ID);
        completion.setOwnerScope(ResourceScope.ENTERPRISE);
        return completion;
    }

    @Test
    void addVersionInheritsCompletionTenant() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        given(completionsMapper.selectOne(any())).willReturn(completion());
        given(promptMapper.selectList(any())).willReturn(List.of());
        given(promptMapper.insert(any(AgentCompletionsPrompt.class))).willAnswer(invocation -> {
            AgentCompletionsPrompt prompt = invocation.getArgument(0);
            prompt.setId(11L);
            return 1;
        });

        CreatePromptDTO dto = new CreatePromptDTO();
        dto.setPromptSystem("system");
        dto.setPromptUser("{{input}}");
        promptService.addVersion(1L, dto);

        ArgumentCaptor<AgentCompletionsPrompt> captor =
                ArgumentCaptor.forClass(AgentCompletionsPrompt.class);
        verify(promptMapper).insert(captor.capture());
        assertEquals(ENTERPRISE_ID, captor.getValue().getTenantId());
        assertEquals(1, captor.getValue().getVersion());
    }

    @Test
    void addVersion_organizationContext_shouldBeRejected() {
        startOrganizationAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        CreatePromptDTO dto = new CreatePromptDTO();
        dto.setPromptUser("{{input}}");

        BizException ex = assertThrows(BizException.class,
                () -> promptService.addVersion(1L, dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(promptMapper, never()).insert(any(AgentCompletionsPrompt.class));
    }

    @Test
    void addVersion_ordinaryUser_shouldBeRejected() {
        AuthContext.setUserId(3L);
        AuthContext.setUsername("user");
        AuthContext.setPermissions(Set.of());
        TenantScopeHolder.start(TenantScope.tenantOnly(
                ENTERPRISE_ID, "user", TenantKind.ENTERPRISE,
                ENTERPRISE_ID, ENTERPRISE_PATH, 1));
        CreatePromptDTO dto = new CreatePromptDTO();
        dto.setPromptUser("{{input}}");

        BizException ex = assertThrows(BizException.class,
                () -> promptService.addVersion(1L, dto));

        assertEquals(CommonErrorCode.FORBIDDEN.getCode(), ex.getErrorCode());
        verify(promptMapper, never()).insert(any(AgentCompletionsPrompt.class));
    }

    @Test
    void activateRejectsPromptFromAnotherTenant() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        given(completionsMapper.selectOne(any())).willReturn(completion());
        AgentCompletionsPrompt prompt = new AgentCompletionsPrompt();
        prompt.setId(11L);
        prompt.setCompletionsId(1L);
        prompt.setTenantId(10L);
        given(promptMapper.selectOne(any())).willReturn(prompt);

        assertThrows(BizException.class, () -> promptService.activate(1L, 11L));
        verify(completionsMapper, never()).updateById(any(AgentCompletions.class));
    }

    @Test
    void activate_setsActivePromptForEnterpriseAdmin() {
        startEnterpriseAdmin(PermissionCodes.ADMIN_COMPLETIONS_UPDATE);
        given(completionsMapper.selectOne(any())).willReturn(completion());
        AgentCompletionsPrompt prompt = new AgentCompletionsPrompt();
        prompt.setId(11L);
        prompt.setCompletionsId(1L);
        prompt.setTenantId(ENTERPRISE_ID);
        given(promptMapper.selectOne(any())).willReturn(prompt);

        promptService.activate(1L, 11L);

        ArgumentCaptor<AgentCompletions> captor = ArgumentCaptor.forClass(AgentCompletions.class);
        verify(completionsMapper).updateById(captor.capture());
        assertEquals(11L, captor.getValue().getActivePromptId());
        assertEquals(ENTERPRISE_ID, captor.getValue().getTenantId());
        assertEquals(ResourceScope.ENTERPRISE, captor.getValue().getOwnerScope());
    }

    @Test
    void listByCompletions_organizationContextReadsEnterpriseRoot() {
        startOrganizationAdmin(PermissionCodes.ADMIN_COMPLETIONS_READ);
        given(completionsMapper.selectOne(any())).willReturn(completion());
        AgentCompletionsPrompt prompt = new AgentCompletionsPrompt();
        prompt.setId(11L);
        prompt.setCompletionsId(1L);
        prompt.setTenantId(ENTERPRISE_ID);
        prompt.setVersion(2);
        given(promptMapper.selectList(any())).willReturn(List.of(prompt));

        List<CompletionsPromptVO> prompts = promptService.listByCompletions(1L);

        assertEquals(1, prompts.size());
        assertEquals(2, prompts.get(0).getVersion());
        @SuppressWarnings("unchecked")
        ArgumentCaptor<LambdaQueryWrapper<AgentCompletionsPrompt>> wrapperCaptor =
                ArgumentCaptor.forClass(LambdaQueryWrapper.class);
        verify(promptMapper).selectList(wrapperCaptor.capture());
        LambdaQueryWrapper<AgentCompletionsPrompt> wrapper = wrapperCaptor.getValue();
        assertTrue(wrapper.getSqlSegment().contains("tenant_id"));
        assertEquals(ENTERPRISE_ID,
                wrapper.getParamNameValuePairs().values().stream()
                        .filter(ENTERPRISE_ID::equals).findFirst().orElse(null));
    }
}
