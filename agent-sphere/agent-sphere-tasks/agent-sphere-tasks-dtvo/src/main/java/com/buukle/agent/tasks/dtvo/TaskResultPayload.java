package com.buukle.agent.tasks.dtvo;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

/** Typed task result payload: either an error or a final reply. */
@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class TaskResultPayload {

    private String error;
    private String reply;

    public static TaskResultPayload error(String message) {
        TaskResultPayload payload = new TaskResultPayload();
        payload.setError(message == null ? "" : message);
        return payload;
    }

    public static TaskResultPayload reply(String content) {
        TaskResultPayload payload = new TaskResultPayload();
        payload.setReply(content == null ? "" : content);
        return payload;
    }
}
