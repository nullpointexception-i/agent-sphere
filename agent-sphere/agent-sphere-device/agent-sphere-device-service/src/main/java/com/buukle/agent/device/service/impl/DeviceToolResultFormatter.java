package com.buukle.agent.device.service.impl;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolCallbackDTO;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolConstants;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolResultPayload;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

/** Formats a desktop local-tool callback into the model-visible result JSON. */
@Component
public class DeviceToolResultFormatter {

    private static final ObjectMapper JSON = new ObjectMapper();

    public String render(LocalToolCallbackDTO callback) {
        if (callback == null) {
            return error("local_tool_failed", "local tool callback was empty");
        }
        String status = callback.getStatus();
        if (LocalToolConstants.STATUS_SUCCEEDED.equals(status)) {
            if (callback.getResultJson() != null && !callback.getResultJson().isBlank()) {
                return callback.getResultJson();
            }
            return success(callback.getSummary());
        }
        if (LocalToolConstants.STATUS_RUNNING.equals(status)) {
            return running(callback.getJobId(), callback.getSummary());
        }
        if (LocalToolConstants.STATUS_CANCELLED.equals(status)) {
            return error("local_tool_cancelled",
                    callback.getErrorMessage() != null && !callback.getErrorMessage().isBlank()
                            ? callback.getErrorMessage() : "local tool was cancelled");
        }
        return error(callback.getErrorCode() != null && !callback.getErrorCode().isBlank()
                        ? callback.getErrorCode() : "local_tool_failed",
                callback.getErrorMessage() != null && !callback.getErrorMessage().isBlank()
                        ? callback.getErrorMessage() : "local tool failed");
    }

    private static String success(String summary) {
        LocalToolResultPayload body = new LocalToolResultPayload();
        body.setStatus(LocalToolConstants.STATUS_SUCCEEDED);
        body.setSummary(summary == null ? "" : summary);
        return json(body);
    }

    private static String running(String jobId, String summary) {
        LocalToolResultPayload body = new LocalToolResultPayload();
        body.setStatus(LocalToolConstants.STATUS_RUNNING);
        body.setJobId(jobId);
        body.setSummary(summary == null ? "" : summary);
        return json(body);
    }

    private static String error(String code, String message) {
        LocalToolResultPayload body = new LocalToolResultPayload();
        body.setError(message == null ? code : message);
        body.setErrorCode(code);
        return json(body);
    }

    private static String json(LocalToolResultPayload body) {
        try {
            return JSON.writeValueAsString(body);
        } catch (Exception e) {
            return "{\"error\":\"local tool failed\"}";
        }
    }
}
