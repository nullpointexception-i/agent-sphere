package com.buukle.agent.instance.dtvo.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.io.Serializable;

@Data
public class UpdateContextSummaryDTO implements Serializable {
    @NotBlank(message = "summary can't be blank")
    @Size(min = 1, max = 50_000)
    private String summary;
}
