package com.buukle.agent.runtime.orchestration.dtvo.vo;

import lombok.AllArgsConstructor;
import lombok.Data;

/** Result of withdrawing a queued message. */
@Data
@AllArgsConstructor
public class QueueWithdrawResultVO {
    private String result;
}
