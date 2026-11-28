package com.buukle.agent.application.dtvo;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class ApplicationStatusDTO {
    @NotBlank
    private String status;
}
