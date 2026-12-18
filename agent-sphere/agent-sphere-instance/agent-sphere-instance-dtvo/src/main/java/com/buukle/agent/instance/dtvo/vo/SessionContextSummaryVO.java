package com.buukle.agent.instance.dtvo.vo;

import lombok.Data;
import lombok.experimental.Accessors;

import java.io.Serializable;

@Data
@Accessors(chain = true)
public class SessionContextSummaryVO implements Serializable {
    private String summary;
}
