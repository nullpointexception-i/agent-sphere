package com.buukle.agent.sso.domain;

import com.baomidou.mybatisplus.annotation.FieldFill;
import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("agent_identity_provider")
public class IdentityProvider {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String code;
    private String type;
    private String name;
    private String issuer;
    private String clientId;
    private String clientSecret;
    private String authorizationEndpoint;
    private String tokenEndpoint;
    private String jwksUrl;
    private String scopes;
    private String claimMappings;
    private Long defaultRoleId;
    /** Owning enterprise root for ENTERPRISE scope; NULL for platform providers. */
    private Long tenantId;
    /** PLATFORM or ENTERPRISE. */
    private String scopeKind;
    /** Optional default organization under the owning enterprise. */
    private Long defaultOrgId;
    /** Resource template (JSONB): the set of resources (MCP / model / completions / instance / docs, etc.) initialized when this identity provider is newly provisioned */
    private String resourceTemplate;
    private Boolean enabled;
    private String status;
    private String remark;
    @TableLogic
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