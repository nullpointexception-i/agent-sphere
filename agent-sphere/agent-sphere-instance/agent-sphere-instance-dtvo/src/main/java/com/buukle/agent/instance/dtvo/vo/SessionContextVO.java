package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

@Data
public class SessionContextVO implements Serializable {
    private Long sessionId;
    private String summary;
    private String tailJson;
    private Integer anchorIndex;
    private Long anchorRunId;
    private Long version;
}
