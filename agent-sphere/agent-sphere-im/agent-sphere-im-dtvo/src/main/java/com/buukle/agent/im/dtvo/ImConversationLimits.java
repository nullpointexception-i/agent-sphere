package com.buukle.agent.im.dtvo;

/** Shared validation limits for IM conversations. */
public final class ImConversationLimits {

    /** Stored conversation title length; auto-generated group names may list up to 10 member names. */
    public static final int TITLE_MAX_LENGTH = 1024;

    private ImConversationLimits() {
    }
}
