package com.buukle.agent.tasks.dtvo.automation;

import lombok.Data;

import java.io.Serializable;

/** Trigger input snapshot: the effective fields sent to ChatRuntimeService.chat. */
@Data
public class TaskAutomationInputVO implements Serializable {

    private String message;
    private Boolean noClarification;
    private Long deviceConnectionId;
}
