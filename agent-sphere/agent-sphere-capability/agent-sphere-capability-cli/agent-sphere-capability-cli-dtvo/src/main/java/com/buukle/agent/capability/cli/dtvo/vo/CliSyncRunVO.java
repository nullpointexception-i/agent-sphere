package com.buukle.agent.capability.cli.dtvo.vo;

import lombok.Data;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.List;

/** One execution record of a CLI auto-sync round. */
@Data
public class CliSyncRunVO implements Serializable {

    private Long id;
    /** SCHEDULED / MANUAL */
    private String triggerType;
    /** RUNNING / SUCCESS / SKIPPED / FAILED */
    private String status;
    private Integer scannedCount;
    private Integer handled;
    private Integer updated;
    private Integer skipped;
    private Integer batchSize;
    private List<SkippedCopy> detail;
    private String skipReason;
    private String errorMessage;
    private Long elapsedMs;
    private LocalDateTime startedAt;
    private LocalDateTime finishedAt;
    private Boolean stale;
    private String createdBy;

    @Data
    public static class SkippedCopy implements Serializable {
        private Long copyId;
        private Long hubCliId;
        private String reason;
        private Integer originVersion;
        private Integer hubVersion;
    }
}
