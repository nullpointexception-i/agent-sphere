package com.buukle.agent.application.dtvo;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateApplicationSceneDTO {
    @NotBlank
    @Size(max = 64)
    private String sceneKey;
    @Size(max = 128)
    private String name;
    @Size(max = 160)
    private String nameKey;
    @Size(max = 512)
    private String description;
    @Size(max = 160)
    private String descriptionKey;
    @NotBlank
    private String sceneType;
    private String config;
    private Integer sortOrder;
    private String status;
    @Size(max = 512)
    private String remark;
}
