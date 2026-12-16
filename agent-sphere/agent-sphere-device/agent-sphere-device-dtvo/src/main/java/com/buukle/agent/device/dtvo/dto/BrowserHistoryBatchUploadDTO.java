package com.buukle.agent.device.dtvo.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
public class BrowserHistoryBatchUploadDTO {
    /** Hard request cap; the service still processes at most HISTORY_MAX_BATCH entries per call. */
    @Valid
    @Size(max = 500, message = "at most 500 history entries per request")
    private List<BrowserHistoryUploadEntryDTO> entries;
}
