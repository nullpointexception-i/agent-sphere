package com.buukle.agent.common.event;

/** Frontend event type for durable active-run input status changes. */
public enum InputMessageEventType implements EventType {
    INPUT_MESSAGE_UPDATED("input_message_updated");

    private final String value;

    InputMessageEventType(String value) {
        this.value = value;
    }

    @Override
    public String value() {
        return value;
    }
}
