package com.buukle.agent.instance.dtvo.dto;

import com.buukle.agent.instance.dtvo.vo.RunAttachment;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;
import java.util.List;

/** Command to admit a message into the durable active-run inbox. */
@Data
public class AdmitInputMessageDTO implements Serializable {
    private Long sessionId;
    /** Optional idempotency key supplied by the caller. */
    private String messageId;
    @NotNull
    private Long anchorRunId;
    private String source;
    @NotBlank
    private String mode;
    @NotBlank
    @Size(max = 5000)
    private String text;
    private List<RunAttachment> attachments;
    private Long modelRouteId;
    private String reasoningEffort;
    private String runMode;
    private Long deviceConnectionId;
    private Boolean noClarification;
}
