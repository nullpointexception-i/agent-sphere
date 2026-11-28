package com.buukle.agent.superagent.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** Desktop local-tool artifact upload (screenshots now; larger media later). */
@Data
public class LocalToolArtifactUploadDTO implements Serializable {

    private String fileName;
    private String contentType;
    private String base64;
}
