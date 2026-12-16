package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

@Data
public class BrowserBookmarkVO {
    private Long id;
    private String clientBookmarkId;
    private String url;
    private String title;
    private String faviconUrl;
    private String folder;
    private Integer sortOrder;
    private Long createdAt;
    private Long updatedAt;
}
