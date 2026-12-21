package com.buukle.agent.capability.cli.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Publish state of one local CLI. */
@Data
public class HubPublishStateVO implements Serializable {

    private Long cliId;
    private Boolean published;
    private Long hubCliId;
    private Integer hubVersion;
    private Integer localVersion;
    private Boolean hasUnpublished;
    private String scopeKind;
}
