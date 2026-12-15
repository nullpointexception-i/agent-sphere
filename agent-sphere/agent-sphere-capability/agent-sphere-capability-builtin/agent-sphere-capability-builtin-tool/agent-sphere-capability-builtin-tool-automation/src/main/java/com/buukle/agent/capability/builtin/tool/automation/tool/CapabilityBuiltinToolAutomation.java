package com.buukle.agent.capability.builtin.tool.automation.tool;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.capability.builtin.tool.automation.dtvo.dto.AutomationExecuteContext;
import com.buukle.agent.capability.builtin.tool.automation.dtvo.vo.AutomationToolResultVO;
import com.buukle.agent.capability.builtin.tool.spi.CapabilityBuiltinToolSpi;
import com.buukle.agent.capability.builtin.tool.spi.constant.BuiltinToolConstants;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteContext;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteResult;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ToolInfoVO;
import com.buukle.agent.capability.builtin.tool.spi.util.ToolSchemaUtil;
import com.buukle.agent.common.error.CommonErrorCode;
import com.buukle.agent.common.exception.BizException;
import com.buukle.agent.tasks.dtvo.automation.CreateTaskAutomationDTO;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationConstants;
import com.buukle.agent.tasks.dtvo.automation.TaskAutomationVO;
import com.buukle.agent.tasks.dtvo.automation.UpdateTaskAutomationDTO;
import com.buukle.agent.tasks.spi.TaskAutomationSpi;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;

/** Lets the agent schedule, inspect, edit, pause, resume or cancel periodic prompts in the session. */
@Slf4j
@Component
@RequiredArgsConstructor
public class CapabilityBuiltinToolAutomation implements CapabilityBuiltinToolSpi {

    private static final String TOOL_DESCRIPTION = """
            Manage periodic automations that send a prompt into the current chat session on a schedule.
            Use this when the user asks to remind, repeat, or automatically run something periodically.
            action=CREATE: create an automation (requires prompt, cron; optional timezone, name, maxRuns, endAt).
              cron is a 6-field Spring cron: second minute hour day month weekday, e.g. "0 0 9 * * *" = daily 09:00.
              timezone defaults to Asia/Shanghai. endAt is ISO local date-time "yyyy-MM-ddTHH:mm:ss".
              Returns the created automation and its next fire times.
            action=LIST: list automations of the current session.
            action=UPDATE: edit an automation (requires automationId; only provided fields change).
            action=PAUSE / RESUME / CANCEL: requires automationId.
            Always tell the user the next fire times and the automation id after creating.
            """;

    private final TaskAutomationSpi taskAutomationSpi;

    @Override
    public BuiltinToolEnum getToolType() {
        return BuiltinToolEnum.AUTOMATION;
    }

    @Override
    public boolean needConfig() {
        return false;
    }

    @Override
    public ToolInfoVO getInfo() {
        ToolInfoVO info = new ToolInfoVO();
        info.setName(BuiltinToolConstants.NAME_PREFIX
                + CapabilityBuiltinToolAutomation.class.getSimpleName());
        info.setDescription(TOOL_DESCRIPTION);
        info.setDisplayNameCn("周期自动化");
        info.setDisplayNameEn("Periodic Automation");
        info.setParamSchema(ToolSchemaUtil.generateParamSchema(AutomationExecuteContext.class));
        info.setResponseSchema(ToolSchemaUtil.generateParamSchema(AutomationToolResultVO.class));
        return info;
    }

    @Override
    public Class<? extends ExecuteContext> getContextType() {
        return AutomationExecuteContext.class;
    }

    @Override
    public Class<? extends ExecuteResult> getResultType() {
        return AutomationToolResultVO.class;
    }

    @Override
    public ExecuteResult execute(ExecuteContext ctx) {
        AutomationExecuteContext automationCtx = (AutomationExecuteContext) ctx;
        String action = automationCtx.getAction() == null ? ""
                : automationCtx.getAction().trim().toUpperCase(Locale.ROOT);
        try {
            return switch (action) {
                case TaskAutomationConstants.ACTION_CREATE -> create(automationCtx);
                case TaskAutomationConstants.ACTION_LIST -> list(automationCtx);
                case TaskAutomationConstants.ACTION_UPDATE -> update(automationCtx);
                case TaskAutomationConstants.ACTION_PAUSE -> pause(automationCtx);
                case TaskAutomationConstants.ACTION_RESUME -> resume(automationCtx);
                case TaskAutomationConstants.ACTION_CANCEL -> cancel(automationCtx);
                default -> error(action, "Unknown action. Supported: CREATE, LIST, UPDATE, PAUSE, RESUME, CANCEL");
            };
        } catch (BizException e) {
            return error(action, e.getMessage());
        } catch (Exception e) {
            log.warn("Automation tool failed: action={}, error={}", action, e.getMessage());
            return error(action, "Internal error: " + e.getMessage());
        }
    }

    private AutomationToolResultVO create(AutomationExecuteContext ctx) {
        CreateTaskAutomationDTO dto = new CreateTaskAutomationDTO();
        dto.setPrompt(ctx.getPrompt());
        dto.setCron(ctx.getCron());
        dto.setTimezone(ctx.getTimezone());
        dto.setName(ctx.getName());
        dto.setMaxRuns(ctx.getMaxRuns());
        dto.setEndAt(parseEndAt(ctx.getEndAt()));
        TaskAutomationVO vo = taskAutomationSpi.create(ctx.getSessionId(), dto);
        return success(TaskAutomationConstants.ACTION_CREATE,
                "Automation created: id=" + vo.getId(), vo);
    }

    private AutomationToolResultVO list(AutomationExecuteContext ctx) {
        List<TaskAutomationVO> automations = taskAutomationSpi.list(ctx.getSessionId(), null);
        AutomationToolResultVO result = new AutomationToolResultVO();
        result.setAction(TaskAutomationConstants.ACTION_LIST);
        result.setSuccess(true);
        result.setMessage("Found " + automations.size() + " automation(s)");
        result.setAutomations(automations);
        return result;
    }

    private AutomationToolResultVO update(AutomationExecuteContext ctx) {
        Long automationId = requireAutomationId(ctx);
        UpdateTaskAutomationDTO dto = new UpdateTaskAutomationDTO();
        dto.setName(ctx.getName());
        dto.setPrompt(ctx.getPrompt());
        dto.setCron(ctx.getCron());
        dto.setTimezone(ctx.getTimezone());
        dto.setMaxRuns(ctx.getMaxRuns());
        dto.setEndAt(parseEndAt(ctx.getEndAt()));
        dto.setClearEndAt(ctx.getClearEndAt());
        dto.setClearMaxRuns(ctx.getClearMaxRuns());
        TaskAutomationVO vo = taskAutomationSpi.update(ctx.getSessionId(), automationId, dto);
        return success(TaskAutomationConstants.ACTION_UPDATE,
                "Automation updated: id=" + vo.getId(), vo);
    }

    private AutomationToolResultVO pause(AutomationExecuteContext ctx) {
        Long automationId = requireAutomationId(ctx);
        TaskAutomationVO vo = taskAutomationSpi.pause(ctx.getSessionId(), automationId);
        return success(TaskAutomationConstants.ACTION_PAUSE,
                "Automation paused: id=" + vo.getId(), vo);
    }

    private AutomationToolResultVO resume(AutomationExecuteContext ctx) {
        Long automationId = requireAutomationId(ctx);
        TaskAutomationVO vo = taskAutomationSpi.resume(ctx.getSessionId(), automationId);
        return success(TaskAutomationConstants.ACTION_RESUME,
                "Automation resumed: id=" + vo.getId(), vo);
    }

    private AutomationToolResultVO cancel(AutomationExecuteContext ctx) {
        Long automationId = requireAutomationId(ctx);
        TaskAutomationVO vo = taskAutomationSpi.cancel(ctx.getSessionId(), automationId);
        return success(TaskAutomationConstants.ACTION_CANCEL,
                "Automation cancelled: id=" + vo.getId(), vo);
    }

    private static Long requireAutomationId(AutomationExecuteContext ctx) {
        if (ctx.getAutomationId() == null) {
            throw new BizException(CommonErrorCode.PARAM_INVALID, "automationId is required");
        }
        return ctx.getAutomationId();
    }

    private static LocalDateTime parseEndAt(String endAt) {
        if (!StringUtils.hasText(endAt)) {
            return null;
        }
        try {
            return LocalDateTime.parse(endAt.trim());
        } catch (DateTimeParseException e) {
            throw new BizException(CommonErrorCode.PARAM_INVALID,
                    "endAt must be ISO local date-time, e.g. 2026-12-31T23:59:59");
        }
    }

    private static AutomationToolResultVO success(String action, String message,
                                                  TaskAutomationVO automation) {
        AutomationToolResultVO result = new AutomationToolResultVO();
        result.setAction(action);
        result.setSuccess(true);
        result.setMessage(message);
        result.setAutomation(automation);
        return result;
    }

    private static AutomationToolResultVO error(String action, String message) {
        AutomationToolResultVO result = new AutomationToolResultVO();
        result.setAction(action);
        result.setSuccess(false);
        result.setMessage(message);
        return result;
    }
}
