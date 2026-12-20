package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.instance.dtvo.dto.UpdateProfileDTO;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UpdateProfileDTOValidationTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void closeValidator() {
        factory.close();
    }

    @Test
    void englishNameIsOptional() {
        UpdateProfileDTO dto = new UpdateProfileDTO();
        dto.setDisplayName("Administrator");
        dto.setAvatar("data:image/png;base64,AAAA");

        Set<ConstraintViolation<UpdateProfileDTO>> violations = validator.validate(dto);

        assertTrue(violations.isEmpty(),
                "saving a profile or avatar must work when the optional English name is empty");
    }

    @Test
    void blankEnglishNameIsAccepted() {
        UpdateProfileDTO dto = new UpdateProfileDTO();
        dto.setDisplayName("Administrator");
        dto.setEnglishName("");

        assertTrue(validator.validate(dto).isEmpty());
    }

    @Test
    void invalidEnglishNameIsStillRejected() {
        UpdateProfileDTO dto = new UpdateProfileDTO();
        dto.setDisplayName("Administrator");
        dto.setEnglishName("123");

        assertFalse(validator.validate(dto).isEmpty());
    }

    @Test
    void blankDisplayNameIsRejected() {
        UpdateProfileDTO dto = new UpdateProfileDTO();
        dto.setDisplayName(" ");
        dto.setEnglishName("Admin");

        assertFalse(validator.validate(dto).isEmpty());
    }
}
