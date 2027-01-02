package com.buukle.agent.completions.dtvo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.Data;

import java.io.Serializable;
import java.util.Map;

@Data
public class ChatCompletionsResp implements Serializable {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Long completionsId;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Long promptId;
    @lombok.ToString.Exclude
    private String content;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @lombok.ToString.Exclude
    private JsonNode result;
    private String model;
    private Map<String, Object> usage;
}
