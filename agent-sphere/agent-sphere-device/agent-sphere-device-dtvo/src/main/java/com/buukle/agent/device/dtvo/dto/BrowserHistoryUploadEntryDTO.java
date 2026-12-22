package com.buukle.agent.device.dtvo.dto;

import lombok.Data;

@Data
public class BrowserHistoryUploadEntryDTO {
    private String clientEntryId;
    private String url;
    private String title;
    private String faviconUrl;
    private Long visitedAt;
    private String visitedBy;
}
