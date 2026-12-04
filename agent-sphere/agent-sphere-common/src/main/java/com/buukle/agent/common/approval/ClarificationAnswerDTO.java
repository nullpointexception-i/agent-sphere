package com.buukle.agent.common.approval;

import java.util.List;

/** Structured answer stored on a resolved clarification input. */
public record ClarificationAnswerDTO(
        String answer,
        String mode,
        List<String> selectedOptions
) {
}
