package com.buukle.agent.capability.builtin.tool.device.dtvo;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

import java.io.Serializable;

/** Typed body returned as a local tool result. */
@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class LocalToolResultPayload implements Serializable {

    private String status;
    private String summary;
    private String error;
    private String errorCode;
    private String jobId;
}
