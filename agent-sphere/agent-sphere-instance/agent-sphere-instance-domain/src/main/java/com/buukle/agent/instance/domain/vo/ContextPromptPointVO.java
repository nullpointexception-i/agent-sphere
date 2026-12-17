package com.buukle.agent.instance.domain.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

import java.io.Serializable;

/** Prompt token point of one main Agent CHAT_REPLY interaction (used by the context composition trend). */
@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ContextPromptPointVO implements Serializable {
    private Long id;
    private Long runId;
    private Integer turnNo;
    private Integer promptTokens;
    private String createdAt;
}
