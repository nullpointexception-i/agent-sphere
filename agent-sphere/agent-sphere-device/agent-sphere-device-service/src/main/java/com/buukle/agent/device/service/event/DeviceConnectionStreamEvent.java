package com.buukle.agent.device.service.event;

import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Notification pushed to the desktop runtime SSE stream. */
@Data
@NoArgsConstructor
public class DeviceConnectionStreamEvent implements Serializable {

    /** task_ready / local_tool_call / local_tool_cancel. */
    private String type;
    private Long taskId;
    private String status;
    /** Event-specific payload (e.g. LocalToolCallDTO). */
    private Object payload;

    public DeviceConnectionStreamEvent(String type, Long taskId, String status) {
        this(type, taskId, status, null);
    }

    public DeviceConnectionStreamEvent(String type, Long taskId, String status, Object payload) {
        this.type = type;
        this.taskId = taskId;
        this.status = status;
        this.payload = payload;
    }
}
