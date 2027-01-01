package com.buukle.agent.completions.dtvo;

import lombok.Data;

import java.io.Serializable;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Input of a single completions call: input is arbitrary JSON matching input_schema, so it is carried as a dynamic field bag.
 */
@Data
public class CompletionsInput implements Serializable {
    @lombok.ToString.Exclude
    private java.util.List<CompletionImage> images;
    private Map<String, Object> values;

    private String verifiedService;
    private Long verifiedTenant;
    private Long verifiedActor;
    private List<String> verifiedActorRoles;
    private String requestKey;
    private String digest;

    public static CompletionsInput of(Map<String, Object> input) {
        CompletionsInput vo = new CompletionsInput();
        vo.setValues(input == null ? new LinkedHashMap<>() : input);
        return vo;
    }
}
