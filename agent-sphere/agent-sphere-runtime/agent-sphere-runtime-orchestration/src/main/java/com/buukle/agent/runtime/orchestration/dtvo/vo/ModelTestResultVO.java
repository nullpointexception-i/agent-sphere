package com.buukle.agent.runtime.orchestration.dtvo.vo;

import lombok.AllArgsConstructor;
import lombok.Data;

/** Model connection test result. */
@Data
@AllArgsConstructor
public class ModelTestResultVO {
    private boolean ok;
    private long latencyMs;
    private String message;
}
