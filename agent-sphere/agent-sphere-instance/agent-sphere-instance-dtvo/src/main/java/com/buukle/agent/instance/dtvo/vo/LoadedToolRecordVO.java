package com.buukle.agent.instance.dtvo.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.time.LocalDateTime;

/** Persisted session-level tool activation record. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LoadedToolRecordVO implements Serializable {
    private Long sessionId;
    private Long tenantId;
    private String toolId;
    private String toolName;
    private String groupId;
    private Long loadedByRunId;
    private LocalDateTime loadedAt;
    private LocalDateTime expiresAt;
}
