package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;

@Data
public class RunSuspensionVO implements Serializable {
    private Long id;
    private Long sessionId;
    private Long runId;
    private Long generation;
    private Integer loopNo;
    private String kind;
    private String resumeAction;
    private String joinPolicy;
    private String state;
    private Long triggerWaitId;
    private String resumePayload;
    private String resumeResultRef;
    private String leaseOwner;
    private LocalDateTime leaseUntil;
    private Integer attempts;
    private String lastError;
    private String closeReason;
    private Long version;
    private Long executionFence;
}
