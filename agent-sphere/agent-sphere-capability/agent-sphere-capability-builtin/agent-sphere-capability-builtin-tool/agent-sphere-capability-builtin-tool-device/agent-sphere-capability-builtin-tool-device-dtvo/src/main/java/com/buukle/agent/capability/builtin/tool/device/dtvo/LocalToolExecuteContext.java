package com.buukle.agent.capability.builtin.tool.device.dtvo;

import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteContext;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Execution context for a tool that runs on a user device. */
@Data
@EqualsAndHashCode(callSuper = true)
public class LocalToolExecuteContext extends ExecuteContext {
    private String toolKey;
    private Long deviceId;
    private Long connectionId;
    private String argumentsJson;
}
