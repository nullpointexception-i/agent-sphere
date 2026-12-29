package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.bootstrap.support.TestMaps;
import com.buukle.agent.capability.builtin.spi.CapabilityBuiltinSpi;
import com.buukle.agent.capability.mcp.spi.CapabilityMcpSpi;
import com.buukle.agent.common.mcp.SessionUserTokenStore;
import com.buukle.agent.common.mcp.TaskMcpCredentialStore;
import com.buukle.agent.common.sub.agent.ToolRefs;
import com.buukle.agent.instance.spi.ClarificationSpi;
import com.buukle.agent.instance.spi.PendingWaitSpi;
import com.buukle.agent.instance.spi.SessionTodoSpi;
import com.buukle.agent.runtime.kernel.constants.ChatClarification;
import com.buukle.agent.runtime.kernel.constants.ExecBindingKeys;
import com.buukle.agent.runtime.kernel.contract.TurnToolCall;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeEventVO;
import com.buukle.agent.runtime.kernel.port.vo.RuntimeTool;
import com.buukle.agent.runtime.kernel.runner.sub.DelegateService;
import com.buukle.agent.runtime.kernel.service.CliExecutorService;
import com.buukle.agent.runtime.kernel.service.ToolResultReadService;
import com.buukle.agent.runtime.kernel.tool.ToolExecutor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ToolExecutorClarificationTest {

    @Mock
    List<CapabilityMcpSpi> mcpSpis;
    @Mock
    CapabilityBuiltinSpi builtinSpi;
    @Mock
    CliExecutorService cliExecutorService;
    @Mock
    SessionTodoSpi sessionTodoSpi;
    @Mock
    ApplicationEventPublisher eventPublisher;
    @Mock
    ClarificationSpi clarificationSpi;
    @Mock
    PendingWaitSpi pendingWaitSpi;
    @Mock
    DelegateService delegateService;
    @Mock
    ToolResultReadService toolResultReadService;
    @Mock
    TaskMcpCredentialStore taskMcpCredentialStore;
    @Mock
    PlatformTransactionManager transactionManager;

    ToolExecutor toolExecutor;

    @BeforeEach
    void setUp() {
        toolExecutor = new ToolExecutor(mcpSpis, builtinSpi, cliExecutorService, sessionTodoSpi,
                eventPublisher, clarificationSpi, pendingWaitSpi, delegateService, toolResultReadService,
                taskMcpCredentialStore, org.mockito.Mockito.mock(SessionUserTokenStore.class));
        ReflectionTestUtils.setField(toolExecutor, "transactionManager", transactionManager);
    }

    private static RuntimeTool clarificationTool() {
        return RuntimeTool.builder()
                .capabilityType("builtin")
                .capabilityId(7L)
                .llmToolName(ChatClarification.CLARIFICATION_TOOL_NAME)
                .toolRef(ToolRefs.builtin(ChatClarification.INTERNAL_NAME))
                .execBinding(TestMaps.map(ExecBindingKeys.BUILTIN_INTERNAL_NAME, ChatClarification.INTERNAL_NAME))
                .build();
    }

    @Test
    void askClarification_createsPendingRowAndConditionInOneTransaction() {
        when(transactionManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(new SimpleTransactionStatus());
        when(clarificationSpi.createPending(any(), any(), any(), anyString(), anyString(),
                anyBoolean(), any(), any(), anyString(), any(), any())).thenReturn(11L);
        when(pendingWaitSpi.createClarificationCondition(any(), any(), anyString(), anyString()))
                .thenReturn(22L);

        String result = toolExecutor.execute(
                new TurnToolCall("call-clarify", ChatClarification.CLARIFICATION_TOOL_NAME,
                        "{\"title\":\"Pick one\",\"type\":\"choice\",\"options\":[{\"label\":\"A\",\"value\":\"a\"}]}"),
                10L, 20L, List.of(clarificationTool()));

        assertTrue(result.contains("\"status\":\"awaiting_user\""), result);
        ArgumentCaptor<String> clarificationId = ArgumentCaptor.forClass(String.class);
        verify(clarificationSpi).createPending(eq(10L), eq(20L), eq(20L), eq("Pick one"), eq("choice"),
                eq(false), any(), eq(null), clarificationId.capture(), eq(null), eq(null));
        verify(pendingWaitSpi).createClarificationCondition(
                eq(10L), eq(20L), eq("call-clarify"), eq(clarificationId.getValue()));
        verify(transactionManager).commit(any());
        ArgumentCaptor<Object> events = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(events.capture());
        assertTrue(events.getValue() instanceof RuntimeEventVO);
    }

    @Test
    void askClarification_conditionFailureRollsBackAndDoesNotEmitPendingEvent() {
        when(transactionManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(new SimpleTransactionStatus());
        when(clarificationSpi.createPending(any(), any(), any(), anyString(), anyString(),
                anyBoolean(), any(), any(), anyString(), any(), any())).thenReturn(11L);
        doThrow(new IllegalStateException("condition failed"))
                .when(pendingWaitSpi).createClarificationCondition(any(), any(), anyString(), anyString());

        String result = toolExecutor.execute(
                new TurnToolCall("call-clarify", ChatClarification.CLARIFICATION_TOOL_NAME,
                        "{\"title\":\"Pick one\",\"type\":\"input\"}"),
                10L, 20L, List.of(clarificationTool()));

        assertTrue(result.contains("Failed to process clarification"), result);
        verify(transactionManager).rollback(any());
        verify(transactionManager, never()).commit(any());
        verify(eventPublisher, never()).publishEvent(any(RuntimeEventVO.class));
    }
}
