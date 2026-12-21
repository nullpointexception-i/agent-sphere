package com.buukle.agent.application.dtvo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class ApplicationVO {
    private Long id;
    private String appKey;
    private String name;
    private String nameKey;
    private String description;
    private String descriptionKey;
    private String defaultLocale;
    private String icon;
    private String appType;
    private String entryMode;
    private String entryKey;
    private String entryUrl;
    private String activeRule;
    private String appVersion;
    private String compatibleAs;
    private String allowedOrigins;
    private String healthUrl;
    /** Ownership scope: PLATFORM / ENTERPRISE / ORGANIZATION / USER. */
    private String ownerScope;
    private Long ownerUserId;
    private String ownerName;
    private Integer sortOrder;
    private String status;
    private String remark;
    private String config;
    private Long sceneCount;
    private Long memberCount;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
