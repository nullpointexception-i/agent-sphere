package com.buukle.agent.capability.builtin.tool.device.dtvo;

import lombok.Data;

import java.io.Serializable;

/** Cancel request sent to a desktop runtime. */
@Data
public class LocalToolCancelDTO implements Serializable {

    private Long runId;
}
