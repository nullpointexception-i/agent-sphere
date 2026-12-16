package com.buukle.agent.instance.dtvo.dto;

import lombok.Data;

import java.io.Serializable;

/** Update a session's active-run input mode override; blank/null clears the override. */
@Data
public class UpdateSessionInputModeDTO implements Serializable {
    private String activeInputMode;
}
