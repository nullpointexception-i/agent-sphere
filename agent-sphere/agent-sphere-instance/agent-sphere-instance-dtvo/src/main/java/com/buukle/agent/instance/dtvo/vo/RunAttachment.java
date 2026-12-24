package com.buukle.agent.instance.dtvo.vo;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.io.Serializable;

/**
 * Timeline image reference (fileStore fileKey + content-type; optional public URL for external images).
 *
 * <p>Bytes for a {@code fileKey} live in {@code agent_file_store} and are fetched through
 * {@code GET /api/v1/files/{fileKey}}. A URL-only entry represents an external image returned by a tool.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record RunAttachment(String fileKey, String contentType, String url) implements Serializable {

    public RunAttachment(String fileKey, String contentType) {
        this(fileKey, contentType, null);
    }
}
