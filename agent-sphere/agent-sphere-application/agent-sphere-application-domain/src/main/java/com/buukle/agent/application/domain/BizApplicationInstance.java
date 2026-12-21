package com.buukle.agent.application.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** Binds one chat scene to an agent instance following the application owner scope. */
@Data
@TableName("biz_application_instance")
public class BizApplicationInstance {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long applicationId;
    private Long sceneId;
    private String ownerScope;
    private Long ownerUserId;
    private Long instanceId;
    private String status;
    private String remark;
    private String systemPrompt;
    private String capabilitySpecs;
    private String instanceConfig;
    private Long templateInstanceId;
    @TableLogic(value = "false", delval = "true")
    private Boolean deleteFlag;
    @TableField(fill = FieldFill.INSERT)
    private Long tenantId;
    @TableField(fill = FieldFill.INSERT)
    private String createdBy;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private String updatedBy;
    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
