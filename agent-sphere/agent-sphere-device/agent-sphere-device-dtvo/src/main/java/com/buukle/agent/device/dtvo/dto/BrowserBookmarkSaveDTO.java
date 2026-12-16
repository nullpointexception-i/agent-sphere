package com.buukle.agent.device.dtvo.dto;

import lombok.Data;

@Data
public class BrowserBookmarkSaveDTO {
    private String clientBookmarkId;
    private String url;
    private String title;
    private String faviconUrl;
    private String folder;
    private Integer sortOrder;
}
