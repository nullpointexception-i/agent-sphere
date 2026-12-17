-- Per-user history clear cursor for IM conversations; messages <= cleared_seq stay
-- intact for other participants but are hidden from the user who cleared the chat.
ALTER TABLE im_conversation_setting
    ADD COLUMN IF NOT EXISTS cleared_seq BIGINT NOT NULL DEFAULT 0;
