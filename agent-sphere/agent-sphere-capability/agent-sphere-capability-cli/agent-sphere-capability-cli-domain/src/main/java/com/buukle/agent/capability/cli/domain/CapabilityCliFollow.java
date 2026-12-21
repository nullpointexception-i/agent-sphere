package com.buukle.agent.capability.cli.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** User subscription to a CLI Hub entry. Following creates no local CLI copy. */
@Data
@TableName("capability_cli_follow")
public class CapabilityCliFollow {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long tenantId;
    private Long userId;
    private Long hubCliId;

    @TableLogic
    private Boolean deleteFlag;

    private LocalDateTime createdAt;
}
