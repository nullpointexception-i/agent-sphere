package com.buukle.agent.common.localtool;

import lombok.Data;

import java.io.Serializable;

/** Cancel request sent to a desktop runtime. */
@Data
public class LocalToolCancelDTO implements Serializable {

    private Long runId;
}
