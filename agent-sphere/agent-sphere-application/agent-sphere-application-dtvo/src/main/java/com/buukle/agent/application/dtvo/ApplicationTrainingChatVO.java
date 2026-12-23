package com.buukle.agent.application.dtvo;

import java.io.Serializable;

/** Accepted scene training message handle. */
public record ApplicationTrainingChatVO(Long runId, String status) implements Serializable {
}
