package com.buukle.agent.capability.builtin.tool.automation.tool;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.capability.builtin.tool.automation.dtvo.dto.AutomationExecuteContext;
import com.buukle.agent.capability.builtin.tool.automation.dtvo.vo.AutomationToolResultVO;
import com.buukle.agent.tasks.dtvo.automation.CreateTaskAutomationDTO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import com.buukle.agent.tasks.spi.TaskAutomationSpi;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CapabilityBuiltinToolAutomationTest {

    @Mock
    private TaskAutomationSpi spi;

    @Test
    void toolIsAutoIncludedWriteL2Session() {
        CapabilityBuiltinToolAutomation tool = new CapabilityBuiltinToolAutomation(spi);
        assertEquals(BuiltinToolEnum.AUTOMATION, tool.getToolType());
        assertFalse(tool.needConfig());
        assertEquals("builtin.CapabilityBuiltinToolAutomation", tool.getInfo().getName());
    }

    @Test
    void createDispatchesToSpi() {
        CapabilityBuiltinToolAutomation tool = new CapabilityBuiltinToolAutomation(spi);
        TaskAutomationVO vo = new TaskAutomationVO();
        vo.setId(4L);
        vo.setStatus(TaskAutomationConstants.STATUS_ACTIVE);
        when(spi.create(eq(10L), any(CreateTaskAutomationDTO.class))).thenReturn(vo);
        AutomationExecuteContext ctx = new AutomationExecuteContext();
        ctx.setSessionId(10L);
        ctx.setAction("CREATE");
        ctx.setPrompt("daily report");
        ctx.setCron("0 0 9 * * *");

        AutomationToolResultVO result = (AutomationToolResultVO) tool.execute(ctx);

        assertTrue(result.isSuccess());
        assertEquals(4L, result.getAutomation().getId());
        verify(spi).create(eq(10L), any(CreateTaskAutomationDTO.class));
    }

    @Test
    void listReturnsSessionAutomations() {
        CapabilityBuiltinToolAutomation tool = new CapabilityBuiltinToolAutomation(spi);
        when(spi.list(10L, null)).thenReturn(List.of(new TaskAutomationVO()));
        AutomationExecuteContext ctx = new AutomationExecuteContext();
        ctx.setSessionId(10L);
        ctx.setAction("LIST");

        AutomationToolResultVO result = (AutomationToolResultVO) tool.execute(ctx);

        assertTrue(result.isSuccess());
        assertEquals(1, result.getAutomations().size());
    }

    @Test
    void updateWithoutIdFails() {
        CapabilityBuiltinToolAutomation tool = new CapabilityBuiltinToolAutomation(spi);
        AutomationExecuteContext ctx = new AutomationExecuteContext();
        ctx.setAction("UPDATE");

        AutomationToolResultVO result = (AutomationToolResultVO) tool.execute(ctx);

        assertFalse(result.isSuccess());
        assertTrue(result.getMessage().contains("automationId"));
    }

    @Test
    void cancelDispatchesToSpi() {
        CapabilityBuiltinToolAutomation tool = new CapabilityBuiltinToolAutomation(spi);
        TaskAutomationVO vo = new TaskAutomationVO();
        vo.setId(5L);
        vo.setStatus(TaskAutomationConstants.STATUS_CANCELLED);
        when(spi.cancel(10L, 5L)).thenReturn(vo);
        AutomationExecuteContext ctx = new AutomationExecuteContext();
        ctx.setAction("CANCEL");
        ctx.setAutomationId(5L);
        ctx.setSessionId(10L);

        AutomationToolResultVO result = (AutomationToolResultVO) tool.execute(ctx);

        assertTrue(result.isSuccess());
        assertEquals(TaskAutomationConstants.STATUS_CANCELLED, result.getAutomation().getStatus());
    }
}
