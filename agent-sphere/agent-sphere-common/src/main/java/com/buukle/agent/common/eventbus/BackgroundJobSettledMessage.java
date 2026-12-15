package com.buukle.agent.common.eventbus;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Cross-replica wake message emitted after a background job notification is committed. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class BackgroundJobSettledMessage implements Serializable {
    private String jobId;
    private Long sessionId;
    private String notificationId;
    private String status;
}
