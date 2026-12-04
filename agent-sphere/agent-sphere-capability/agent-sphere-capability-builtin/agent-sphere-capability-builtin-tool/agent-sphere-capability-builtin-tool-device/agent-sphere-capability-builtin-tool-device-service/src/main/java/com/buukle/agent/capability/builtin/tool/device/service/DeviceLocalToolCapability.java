package com.buukle.agent.capability.builtin.tool.device.service;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecuteContext;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecuteResult;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecutionRequest;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolCapabilitySpi;
import com.buukle.agent.capability.builtin.tool.device.spi.LocalToolExecutionSpi;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteContext;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteResult;
import com.buukle.agent.capability.builtin.tool.spi.dtvo.ToolInfoVO;
import com.buukle.agent.common.context.AuthContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Adapts device tool execution to the builtin tool contract. The {@code local}
 * flag keeps this provider out of the server-side builtin catalog.
 */
@Service
@RequiredArgsConstructor
public class DeviceLocalToolCapability implements LocalToolCapabilitySpi {

    private final LocalToolExecutionSpi executionSpi;

    @Override
    public BuiltinToolEnum getToolType() {
        return BuiltinToolEnum.LOCAL;
    }

    @Override
    public ToolInfoVO getInfo() {
        ToolInfoVO info = new ToolInfoVO();
        info.setName("local");
        info.setDescription("Device-executed tool");
        info.setDisplayNameCn("本地工具");
        info.setDisplayNameEn("Local tool");
        return info;
    }

    @Override
    public Class<? extends ExecuteContext> getContextType() {
        return LocalToolExecuteContext.class;
    }

    @Override
    public ExecuteResult execute(ExecuteContext ctx) {
        if (ctx instanceof LocalToolExecuteContext local) {
            return executeLocal(local);
        }
        throw new IllegalArgumentException("local tool requires LocalToolExecuteContext");
    }

    @Override
    public Class<? extends ExecuteResult> getResultType() {
        return LocalToolExecuteResult.class;
    }

    @Override
    public boolean needConfig() {
        return true;
    }

    @Override
    public LocalToolExecuteResult executeLocal(LocalToolExecuteContext context) {
        LocalToolExecutionRequest request = LocalToolExecutionRequest.builder()
                .sessionId(context.getSessionId())
                .runId(context.getRunId())
                .callId(context.getCallId())
                .connectionId(context.getConnectionId())
                .toolKey(context.getToolKey())
                .toolName(context.getToolKey())
                .username(AuthContext.getUsername())
                .argumentsJson(context.getArgumentsJson())
                .build();
        LocalToolExecuteResult result = new LocalToolExecuteResult();
        result.setText(executionSpi.execute(request));
        return result;
    }
}
