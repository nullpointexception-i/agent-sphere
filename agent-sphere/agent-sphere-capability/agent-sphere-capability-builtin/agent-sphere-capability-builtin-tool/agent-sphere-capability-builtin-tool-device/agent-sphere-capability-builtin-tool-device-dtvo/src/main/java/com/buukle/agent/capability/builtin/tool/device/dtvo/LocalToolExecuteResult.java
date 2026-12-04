package com.buukle.agent.capability.builtin.tool.device.dtvo;

import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteResult;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Result of a device-executed tool. */
@Data
@EqualsAndHashCode(callSuper = true)
public class LocalToolExecuteResult extends ExecuteResult {
    private String text;
    private String payloadJson;
}
