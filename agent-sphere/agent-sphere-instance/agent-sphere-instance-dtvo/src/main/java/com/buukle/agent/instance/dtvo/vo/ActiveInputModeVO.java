package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Effective active-run input mode plus the resolved layer values. */
@Data
public class ActiveInputModeVO implements Serializable {
    private String effectiveMode;
    private String source;
    private String defaultMode;
    private String userMode;
    private String instanceMode;
    private String sessionMode;
}
