package com.buukle.agent.device.dtvo.enums;

/** Actor that visited a server-side browser history entry. */
public enum BrowserHistoryVisitor {
    USER,
    AGENT;

    public static BrowserHistoryVisitor from(String value) {
        if (value == null || value.isBlank()) {
            return USER;
        }
        for (BrowserHistoryVisitor visitor : values()) {
            if (visitor.name().equalsIgnoreCase(value.trim())) {
                return visitor;
            }
        }
        return USER;
    }
}
