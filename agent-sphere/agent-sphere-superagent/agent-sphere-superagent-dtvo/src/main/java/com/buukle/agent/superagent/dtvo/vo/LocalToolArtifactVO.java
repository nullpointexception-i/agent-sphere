package com.buukle.agent.superagent.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Stored desktop local-tool artifact. */
@Data
public class LocalToolArtifactVO implements Serializable {

    private String fileKey;
    private String fileName;
    private String contentType;
    private long sizeBytes;
}
