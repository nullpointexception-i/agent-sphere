package com.buukle.agent.application.dtvo;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateApplicationDTO {
    @NotBlank
    @Size(max = 64)
    private String appKey;
    @NotBlank
    @Size(max = 128)
    private String name;
    @Size(max = 512)
    private String description;
    @Size(max = 256)
    private String icon;
    private String appType;
    private String entryMode;
    @Size(max = 64)
    private String entryKey;
    @Size(max = 1024)
    private String entryUrl;
    @Size(max = 256)
    private String activeRule;
    @Size(max = 64)
    private String appVersion;
    @Size(max = 128)
    private String compatibleAs;
    private String allowedOrigins;
    @Size(max = 1024)
    private String healthUrl;
    private String visibility;
    /** Optional explicit shared scope for tenant-visible applications. */
    private String ownerScope;
    @Size(max = 160)
    private String nameKey;
    @Size(max = 160)
    private String descriptionKey;
    private Integer sortOrder;
    private Long ownerUserId;
    private String status;
    @Size(max = 512)
    private String remark;
    private String config;
}
