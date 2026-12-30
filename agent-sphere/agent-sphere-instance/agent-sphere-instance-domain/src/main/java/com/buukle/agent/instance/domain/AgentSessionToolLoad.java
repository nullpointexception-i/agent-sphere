package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Session-level record of a tool activated through tool_lib. PK = (session_id, tool_id). */
@Data
@TableName("agent_session_tool_load")
public class AgentSessionToolLoad {
    /** Composite PK is (session_id, tool_id); SQL operations use wrappers/upsert, not xxById. */
    @TableId(value = "session_id", type = IdType.INPUT)
    private Long sessionId;
    private Long tenantId;
    private String toolId;
    private String toolName;
    private String groupId;
    private Long loadedByRunId;
    private LocalDateTime loadedAt;
    private LocalDateTime expiresAt;
    @TableField(fill = FieldFill.INSERT)
    private String createdBy;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private String updatedBy;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
