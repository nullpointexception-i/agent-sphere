package com.buukle.agent.instance.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Session-wide model context: compressed summary + recent uncompressed tail across runs. */
@Data
@TableName("agent_session_context")
public class AgentSessionContext {
    @TableId(value = "session_id", type = IdType.INPUT)
    private Long sessionId;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    private String summary;
    private String tailJson;
    private Integer anchorIndex;
    private Long anchorRunId;
    private Long version;
    @TableLogic(value = "false", delval = "true")
    private Boolean deleteFlag;
    @TableField(fill = FieldFill.INSERT)
    private String createdBy;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private String updatedBy;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
