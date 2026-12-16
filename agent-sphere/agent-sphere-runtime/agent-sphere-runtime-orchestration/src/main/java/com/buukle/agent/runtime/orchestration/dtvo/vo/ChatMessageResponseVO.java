package com.buukle.agent.runtime.orchestration.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

@Data
public class ChatMessageResponseVO implements Serializable {
    private Long runId;
    private String status;
    private String queueId;
    /** Durable input message id; equals queueId so withdraw and Timeline refs share one id. */
    private String messageId;
    /** Resolved mode snapshot of this send (APPEND / INTERRUPT). */
    private String mode;
    /** Timeline seq of the durable input row when the send was deferred. */
    private Long timelineSeq;
}
