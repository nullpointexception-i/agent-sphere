package com.buukle.agent.infrastructure.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

/** Generic upload/delete acknowledgement. */
@Data
@AllArgsConstructor
public class ApiMessageVO {
    private String message;
}
