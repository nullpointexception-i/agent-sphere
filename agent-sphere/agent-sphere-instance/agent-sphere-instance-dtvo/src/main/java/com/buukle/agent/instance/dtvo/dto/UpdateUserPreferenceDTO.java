package com.buukle.agent.instance.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** Update the current user's global active-run input mode; blank/null clears the override. */
@Data
public class UpdateUserPreferenceDTO implements Serializable {
    private String activeInputMode;
}
