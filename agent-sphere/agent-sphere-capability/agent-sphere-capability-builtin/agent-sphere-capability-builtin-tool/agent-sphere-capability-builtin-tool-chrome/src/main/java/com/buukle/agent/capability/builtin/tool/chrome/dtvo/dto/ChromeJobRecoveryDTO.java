package com.buukle.agent.capability.builtin.tool.chrome.dtvo.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Recovery metadata stored on a Chrome background job. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ChromeJobRecoveryDTO implements Serializable {
    private String failKey;
}
