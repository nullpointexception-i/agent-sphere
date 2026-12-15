package com.buukle.agent.runtime.kernel.service;

import com.buukle.agent.instance.dtvo.vo.AgentToolCallRecordVO;
import com.buukle.agent.instance.dtvo.vo.BackgroundJobVO;
import com.buukle.agent.instance.spi.AgentToolCallRecordSpi;
import com.buukle.agent.instance.spi.BackgroundJobSpi;
import com.buukle.agent.runtime.kernel.constants.RunnerConstants;
import com.buukle.agent.runtime.kernel.constants.ToolResultReadConstants;
import com.buukle.agent.runtime.kernel.constants.ToolResultReadErrorCode;
import com.buukle.agent.runtime.kernel.port.vo.ToolResultReadVO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Paged read of historical tool results: reads only artifacts of the current session, at most 8000 characters per call. */
@Service
@RequiredArgsConstructor
public class ToolResultReadService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String READ_FAILED_FALLBACK =
            "{\"error\":\"" + ToolResultReadErrorCode.READ_FAILED.code() + "\"}";

    private final AgentToolCallRecordSpi toolCallRecordSpi;
    private final BackgroundJobSpi backgroundJobSpi;

    public String read(Long sessionId, String argumentsJson) {
        try {
            JsonNode args = JSON.readTree(argumentsJson == null || argumentsJson.isBlank()
                    ? RunnerConstants.EMPTY_JSON_ARGS : argumentsJson);
            String callId = args.path(ToolResultReadConstants.ARG_CALL_ID).asText("");
            if (callId.isBlank()) {
                return error(ToolResultReadErrorCode.CALL_ID_REQUIRED, callId, null);
            }
            ArtifactView artifactView = resolveArtifact(sessionId, callId);
            if (artifactView == null) {
                return error(ToolResultReadErrorCode.ARTIFACT_NOT_FOUND, callId, null);
            }
            String artifact = artifactView.artifact();
            if (artifact == null || artifact.isBlank()) {
                return error(ToolResultReadErrorCode.ARTIFACT_EMPTY, callId, artifactView.toolName());
            }
            int total = artifact.length();
            int offset = Math.max(0, args.path(ToolResultReadConstants.ARG_OFFSET).asInt(0));
            int maxChars = clamp(args.path(ToolResultReadConstants.ARG_MAX_CHARS)
                    .asInt(ToolResultReadConstants.DEFAULT_MAX_CHARS));
            if (offset >= total) {
                offset = total;
            }
            int end = Math.min(total, offset + maxChars);
            ToolResultReadVO.Chunk out = new ToolResultReadVO.Chunk(
                    callId,
                    artifactView.toolName(),
                    total,
                    offset,
                    end < total ? end : null,
                    end < total,
                    artifact.substring(offset, end));
            return JSON.writeValueAsString(out);
        } catch (Exception e) {
            return error(ToolResultReadErrorCode.READ_FAILED, "", null);
        }
    }

    /**
     * Resolve by tool call id first, then by background job id. Background callbacks run asynchronously:
     * the tool call row keeps the immediate "running" receipt, while the final result lives on the job.
     */
    private ArtifactView resolveArtifact(Long sessionId, String callId) {
        AgentToolCallRecordVO record = toolCallRecordSpi.getBySessionAndCallId(sessionId, callId);
        String artifact = record == null ? null : record.getArtifact();
        String toolName = record == null ? null : record.getToolName();
        BackgroundJobVO job = backgroundJobSpi.getBySessionAndJobId(sessionId, callId);
        if (job != null) {
            String jobResult = firstNonBlank(job.getResultJson(), job.getResultSummary(),
                    job.getErrorMessage());
            if (jobResult != null) {
                artifact = jobResult;
                toolName = job.getToolName();
            }
        }
        return artifact == null && toolName == null
                ? null : new ArtifactView(artifact, toolName);
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }

    private record ArtifactView(String artifact, String toolName) {
    }

    private static int clamp(int value) {
        return Math.min(ToolResultReadConstants.MAX_MAX_CHARS,
                Math.max(ToolResultReadConstants.MIN_MAX_CHARS, value));
    }

    private static String error(ToolResultReadErrorCode code, String callId, String toolName) {
        try {
            return JSON.writeValueAsString(new ToolResultReadVO.Error(
                    code.code(), callId, toolName));
        } catch (Exception e) {
            return READ_FAILED_FALLBACK;
        }
    }
}
