package com.buukle.agent.capability.cli.dtvo.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.io.Serializable;

@Data
public class UpdateCliStatusDTO implements Serializable {
    @NotBlank(message = "status can't be blank")
    private String status;
}
