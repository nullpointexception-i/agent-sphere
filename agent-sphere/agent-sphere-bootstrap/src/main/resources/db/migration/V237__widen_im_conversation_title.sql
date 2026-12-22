-- Widen conversation titles for auto-generated group names built from member nicknames.

ALTER TABLE im_conversation
    ALTER COLUMN title TYPE VARCHAR(1024);
