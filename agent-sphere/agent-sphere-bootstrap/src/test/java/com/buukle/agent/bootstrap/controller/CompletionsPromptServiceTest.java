package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.completions.domain.AgentCompletions;
import com.buukle.agent.completions.domain.AgentCompletionsPrompt;
import com.buukle.agent.completions.dtvo.CreatePromptDTO;
import com.buukle.agent.completions.repository.CompletionsMapper;
import com.buukle.agent.completions.repository.CompletionsPromptMapper;
import com.buukle.agent.completions.service.impl.CompletionsPromptServiceImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class CompletionsPromptServiceTest {

    @Mock
    CompletionsMapper completionsMapper;
    @Mock
    CompletionsPromptMapper promptMapper;

    @InjectMocks
    CompletionsPromptServiceImpl promptService;

    @Test
    void addVersionInheritsCompletionTenant() {
        AgentCompletions completion = new AgentCompletions();
        completion.setId(1L);
        completion.setTenantId(9L);
        given(completionsMapper.selectById(1L)).willReturn(completion);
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
        assertEquals(9L, captor.getValue().getTenantId());
        assertEquals(1, captor.getValue().getVersion());
    }

    @Test
    void activateRejectsPromptFromAnotherTenant() {
        AgentCompletions completion = new AgentCompletions();
        completion.setId(1L);
        completion.setTenantId(9L);
        AgentCompletionsPrompt prompt = new AgentCompletionsPrompt();
        prompt.setId(11L);
        prompt.setCompletionsId(1L);
        prompt.setTenantId(10L);
        given(completionsMapper.selectById(1L)).willReturn(completion);
        given(promptMapper.selectById(11L)).willReturn(prompt);

        assertThrows(BizException.class, () -> promptService.activate(1L, 11L));
        verify(completionsMapper, never()).updateById(any(AgentCompletions.class));
    }
}
