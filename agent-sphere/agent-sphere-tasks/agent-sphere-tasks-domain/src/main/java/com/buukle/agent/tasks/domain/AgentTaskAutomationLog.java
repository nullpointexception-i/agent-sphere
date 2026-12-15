package com.buukle.agent.tasks.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Trigger / execution log of a periodic automation (XXL-JOB style job log). */
@Data
@TableName("agent_task_automation_log")
public class AgentTaskAutomationLog {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long automationId;
    private Long sessionId;
    private LocalDateTime scheduledFireAt;
    private LocalDateTime actualFireAt;
    private String status;
    private Long runId;
    private String errorMessage;
    private Integer durationMs;
    /** Snapshot of the SendMessageDTO fields actually used by the trigger (JSON). */
    private String inputJson;
    /** Final assistant reply of the triggered run. */
    private String resultText;
    private LocalDateTime createdAt;
}
