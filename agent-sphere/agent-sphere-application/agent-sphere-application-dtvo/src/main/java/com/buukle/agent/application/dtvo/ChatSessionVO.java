package com.buukle.agent.application.dtvo;

import lombok.Data;

import java.io.Serializable;

/** Session handle returned to an embedded application that wants to open AS chat. */
@Data
public class ChatSessionVO implements Serializable {

    private Long sessionId;
}
