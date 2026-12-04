package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

import java.io.Serializable;

/** Stored desktop local-tool artifact. */
@Data
public class DeviceToolArtifactVO implements Serializable {

    private String fileKey;
    private String fileName;
    private String contentType;
    private long sizeBytes;
}
