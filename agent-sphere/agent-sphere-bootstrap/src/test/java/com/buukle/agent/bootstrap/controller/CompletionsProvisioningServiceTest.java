package com.buukle.agent.bootstrap.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.buukle.agent.completions.dtvo.CompletionsPromptVO;
import com.buukle.agent.completions.dtvo.CompletionsVO;
import com.buukle.agent.completions.dtvo.CreateCompletionsDTO;
import com.buukle.agent.completions.dtvo.TenantCompletionProvisionDTO;
import com.buukle.agent.completions.service.CompletionsPromptService;
import com.buukle.agent.completions.service.CompletionsService;
import com.buukle.agent.common.constant.TenantKind;
import com.buukle.agent.common.context.TenantScope;
import com.buukle.agent.common.context.TenantScopeHolder;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.completions.service.impl.CompletionsProvisioningServiceImpl;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class CompletionsProvisioningServiceTest {

    @Mock
    CompletionsService completionsService;
    @Mock
    CompletionsPromptService completionsPromptService;

    @InjectMocks
    CompletionsProvisioningServiceImpl provisioningService;

    @BeforeEach
    void enterEnterpriseScope() {
        TenantScopeHolder.start(new TenantScope(
                null, "system", 9L, Set.of(9L), false, Set.of(9L), false,
                TenantKind.ENTERPRISE, 9L, "/1/9/", 1));
    }

    @AfterEach
    void clearScope() {
        TenantScopeHolder.clear();
    }

    @Test
    void rejectsNonEnterpriseScope() {
        TenantScopeHolder.start(TenantScope.tenantOnly(10L, "user"));
        TenantCompletionProvisionDTO dto = new TenantCompletionProvisionDTO();
        dto.setName("Default");

        assertThrows(BizException.class, () -> provisioningService.ensureTenantCompletion(dto));
        verify(completionsService, never()).create(any());
    }

    @Test
    void skipsExistingCompletionWithSameBusinessType() {
        Page<CompletionsVO> existing = new Page<>(1, 20);
        CompletionsVO vo = new CompletionsVO();
        vo.setId(3L);
        vo.setBusinessType("resume_parse");
        existing.setRecords(List.of(vo));
        given(completionsService.list(eq("Default"), any(), any(), eq(1), eq(20)))
                .willReturn(existing);
        TenantCompletionProvisionDTO dto = new TenantCompletionProvisionDTO();
        dto.setName("Default");
        dto.setBusinessType("resume_parse");

        assertNull(provisioningService.ensureTenantCompletion(dto));
        verify(completionsService, never()).create(any());
        verify(completionsPromptService, never()).addVersion(any(), any());
    }

    @Test
    void createsCompletionAndActivatesPrompt() {
        Page<CompletionsVO> empty = new Page<>(1, 20);
        empty.setRecords(List.of());
        given(completionsService.list(eq("Default"), any(), any(), eq(1), eq(20)))
                .willReturn(empty);
        CompletionsVO created = new CompletionsVO();
        created.setId(8L);
        given(completionsService.create(any(CreateCompletionsDTO.class))).willReturn(created);
        CompletionsPromptVO prompt = new CompletionsPromptVO();
        prompt.setId(9L);
        given(completionsPromptService.addVersion(eq(8L), any())).willReturn(prompt);

        TenantCompletionProvisionDTO dto = new TenantCompletionProvisionDTO();
        dto.setName("Default");
        dto.setBusinessType("resume_parse");
        dto.setPromptUser("input");
        dto.setModelRouteId(22L);

        assertEquals(8L, provisioningService.ensureTenantCompletion(dto));

        ArgumentCaptor<CreateCompletionsDTO> captor = ArgumentCaptor.forClass(CreateCompletionsDTO.class);
        verify(completionsService).create(captor.capture());
        assertEquals(22L, captor.getValue().getModelRouteId());
        verify(completionsPromptService).activate(8L, 9L);
    }
}
