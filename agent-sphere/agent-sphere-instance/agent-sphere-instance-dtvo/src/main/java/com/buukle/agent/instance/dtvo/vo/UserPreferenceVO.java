package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Current user's global active-run input mode preference. */
@Data
public class UserPreferenceVO implements Serializable {
    /** Null means no override (fall back to default/inherited layers). */
    private String activeInputMode;
    private String defaultActiveInputMode;
}
