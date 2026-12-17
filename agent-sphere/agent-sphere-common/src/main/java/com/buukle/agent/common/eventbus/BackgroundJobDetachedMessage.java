package com.buukle.agent.common.eventbus;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Cross-replica wake message emitted after a running SYNC job is converted to BACKGROUND. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class BackgroundJobDetachedMessage implements Serializable {
    private String jobId;
    private Long sessionId;
}
