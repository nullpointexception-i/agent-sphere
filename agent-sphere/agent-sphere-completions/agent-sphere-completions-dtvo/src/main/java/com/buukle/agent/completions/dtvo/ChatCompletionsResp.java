package com.buukle.agent.completions.dtvo;

import lombok.Data;

import java.io.Serializable;
import java.util.Map;

@Data
public class ChatCompletionsResp implements Serializable {
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    private Long completionsId;
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    private Long promptId;
    @lombok.ToString.Exclude
    private String content;
    private String model;
    private Map<String, Object> usage;
}
