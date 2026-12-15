package com.buukle.agent.capability.builtin.tool.chrome.dtvo.vo;

import com.buukle.agent.capability.builtin.tool.spi.dtvo.ExecuteResult;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Immediate acknowledgement returned when a browser command becomes an asynchronous background job. */
@Data
@EqualsAndHashCode(callSuper = true)
public class ChromeRunningResultVO extends ExecuteResult {
    private String status;
    private String jobId;
    private String message;
}
