package com.buukle.agent.completions.dtvo;

import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;
import java.util.Map;

@Data
public class ChatCompletionsReq implements Serializable {
    @Size(max = 64)
    private String code;
    @Size(max = 512)
    private String subject;
    @Size(max = 64)
    private String businessType;
    @lombok.ToString.Exclude
    private java.util.List<CompletionImage> images;
    private Map<String, Object> input;
}
