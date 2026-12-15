package com.buukle.agent.instance.dtvo.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Terminal result supplied by a browser/device callback or a timeout/cancel path. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BackgroundJobResult {
    private String jobId;
    private String status;
    private String resultJson;
    private String resultSummary;
    private String errorCode;
    private String errorMessage;
    private String lastError;
}
