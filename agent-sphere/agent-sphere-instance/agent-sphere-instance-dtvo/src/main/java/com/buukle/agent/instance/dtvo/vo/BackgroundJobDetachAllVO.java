package com.buukle.agent.instance.dtvo.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.List;

/** Result of moving every running foreground job of a session to background observation. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class BackgroundJobDetachAllVO implements Serializable {
    private int converted;
    private List<BackgroundJobVO> jobs;
}
