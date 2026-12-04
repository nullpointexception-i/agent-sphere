package com.buukle.agent.instance.dtvo.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

/** Message feedback value returned after an update. */
@Data
@AllArgsConstructor
public class FeedbackValueDTO {
    private String value;
}
