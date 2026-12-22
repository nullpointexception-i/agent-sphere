package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

@Data
public class BrowserHistoryEntryVO {
    private Long id;
    private String clientEntryId;
    private String url;
    private String title;
    private String faviconUrl;
    private Long visitedAt;
    private Long deviceId;
    private String source;
    private String visitedBy;
}
