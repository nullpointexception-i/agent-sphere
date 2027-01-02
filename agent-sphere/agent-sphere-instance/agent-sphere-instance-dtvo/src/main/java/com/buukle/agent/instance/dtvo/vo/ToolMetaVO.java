package com.buukle.agent.instance.dtvo.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/**
 * Display metadata for a tool call in the timeline.
 *
 * <p>Typed contract for {@code content.meta}; fields are omitted from JSON when null so the
 * frontend can distinguish absent metadata from explicit empty values.
 */
@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ToolMetaVO implements Serializable {

    private String status;
    private String reason;
    private Long durationMs;
    private String error;
    private Boolean failed;

    private String action;
    private String title;
    private String summary;
    private String nextAction;
    private Integer percent;
    private String message;

    private String url;
    private String host;
    private String query;
    private Integer statusCode;
    private String method;
    private String resultType;
    private String warning;
    private String errorCategory;

    private Integer chars;
    private Boolean truncated;
    private String needle;
    private String mode;
    private Integer haystackChars;
    private Boolean hit;

    private Long waitMs;
    private Long elapsedMs;
    private Long resumedAtMs;
    private String resumedAt;
    private Long startedAtMs;

    private String name;
    private Integer total;
    private Integer previewChars;
    private List<String> names;
    private String group;
    private Integer requested;
    private Integer loaded;
    private Integer removed;

    private String callId;
    private String toolName;
    private Long totalChars;
    private Long offset;
    private Long nextOffset;

    private Long tabId;
    private String selector;
    private String text;
    private String code;
    private String key;
    private String direction;
    private String fileName;
    private Long ref;
    private Long x;
    private Long y;

    private String time;
    private String timezone;
    private String weekday;

    private String command;
    private String cwd;
    private String keys;
    private String app;
    private String windowTitle;
    private String button;
    private Long dy;
    private Boolean screenshot;
    private Integer exitCode;
    private String firstLine;
    private Integer stdoutChars;
    private Integer stderrChars;

    private Long serverId;
    private String server;

    private Long documentId;
    private Long version;
    private Long totalLines;
}
