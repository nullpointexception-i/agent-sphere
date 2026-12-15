package com.buukle.agent.tasks.dtvo.automation;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Next fire times preview. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class TaskAutomationPreviewVO implements Serializable {

    private List<LocalDateTime> nextFireTimes = new ArrayList<>();
}
