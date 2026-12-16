package com.buukle.agent.device.dtvo.vo;

import lombok.Data;

import java.util.ArrayList;
import java.util.List;

@Data
public class BrowserHistoryBatchResultVO {
    private int accepted;
    private List<String> skipped = new ArrayList<>();
}
