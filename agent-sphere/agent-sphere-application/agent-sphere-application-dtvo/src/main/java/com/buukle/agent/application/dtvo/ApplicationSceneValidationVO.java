package com.buukle.agent.application.dtvo;

import lombok.Data;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Data
public class ApplicationSceneValidationVO {
    private boolean valid;
    private List<String> errors = new ArrayList<>();
    private List<String> warnings = new ArrayList<>();
    private Map<String, Object> resolved = new LinkedHashMap<>();
}
