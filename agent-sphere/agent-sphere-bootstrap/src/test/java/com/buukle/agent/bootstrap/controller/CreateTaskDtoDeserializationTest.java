package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.tasks.dtvo.CreateTaskDTO;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class CreateTaskDtoDeserializationTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    void configAsString_shouldDeserializeToMap() throws Exception {
        String body = "{\"goal\":\"寻访\",\"businessType\":\"sourcing\",\"config\":\"{\\\"channels\\\":[\\\"example\\\"]}\"}";
        CreateTaskDTO dto = MAPPER.readValue(body, CreateTaskDTO.class);
        assertEquals("example", dto.getConfig().path("channels").get(0).asText());
    }

    @Test
    void configAsObject_shouldDeserializeToMap() throws Exception {
        String body = "{\"goal\":\"寻访\",\"businessType\":\"sourcing\",\"config\":{\"channels\":[\"example\"]}}";
        CreateTaskDTO dto = MAPPER.readValue(body, CreateTaskDTO.class);
        assertEquals("example", dto.getConfig().path("channels").get(0).asText());
    }

    @Test
    void tenantCode_shouldDeserialize() throws Exception {
        String body = "{\"goal\":\"sourcing\",\"businessType\":\"sourcing\",\"tenantCode\":\"acme\"}";
        CreateTaskDTO dto = MAPPER.readValue(body, CreateTaskDTO.class);
        assertEquals("acme", dto.getTenantCode());
    }

    @Test
    void nullFields_shouldRemainNull() throws Exception {
        String body = "{\"goal\":\"寻访\",\"businessType\":\"sourcing\"}";
        CreateTaskDTO dto = MAPPER.readValue(body, CreateTaskDTO.class);
        assertNull(dto.getConfig());
        assertNull(dto.getContext());
        assertNull(dto.getExpectedOutput());
    }
}
