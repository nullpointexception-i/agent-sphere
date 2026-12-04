package com.buukle.agent.capability.builtin.tool.device.dtvo;

import lombok.Data;

import java.io.Serializable;

/** Result (or start acknowledgement) sent by the desktop for one local tool call. */
@Data
public class LocalToolCallbackDTO implements Serializable {

    private String commandId;
    private Long runId;
    private String status;
    private String summary;
    private String resultJson;
    private String errorCode;
    private String errorMessage;
    private String jobId;
    private Integer progress;
}
