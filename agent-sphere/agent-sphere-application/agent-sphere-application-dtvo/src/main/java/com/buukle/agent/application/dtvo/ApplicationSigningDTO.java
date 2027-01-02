package com.buukle.agent.application.dtvo;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.ToString;

@Data
public class ApplicationSigningDTO {
    private boolean enabled;
    @PositiveOrZero
    private long revision;

    @Size(min = 24, max = 512)
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @ToString.Exclude
    private String hmacSecret;
}
