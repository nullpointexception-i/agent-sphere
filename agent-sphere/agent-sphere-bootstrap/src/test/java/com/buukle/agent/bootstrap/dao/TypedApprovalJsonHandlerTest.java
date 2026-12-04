package com.buukle.agent.bootstrap.dao;

import com.baomidou.mybatisplus.extension.handlers.JacksonTypeHandler;
import com.buukle.agent.common.approval.ApprovalDecisionDTO;
import com.buukle.agent.common.approval.ClarificationAnswerDTO;
import com.buukle.agent.instance.domain.AgentToolApproval;
import com.buukle.agent.superagent.domain.AgentSessionInput;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

/**
 * Locks in MyBatis-Plus 3.5.9's {@code (Class, Field)} JSON handler contract: the entity field's
 * generic type must survive, otherwise {@code List<ApprovalDecisionDTO>} degrades to maps.
 */
class TypedApprovalJsonHandlerTest {

    @Test
    void decisionsDeserializeAsTypedRecords() throws Exception {
        Field field = AgentToolApproval.class.getDeclaredField("decisions");
        JacksonTypeHandler handler = new JacksonTypeHandler(field.getType(), field);

        Object parsed = handler.parse(
                "[{\"callId\":\"call-1\",\"decision\":\"ALLOW_ONCE\"}]");

        List<?> decisions = assertInstanceOf(List.class, parsed);
        assertEquals(1, decisions.size());
        assertEquals(new ApprovalDecisionDTO("call-1", "ALLOW_ONCE"), decisions.get(0));
    }

    @Test
    void clarificationAnswerDeserializesAsTypedRecord() throws Exception {
        Field field = AgentSessionInput.class.getDeclaredField("answer");
        JacksonTypeHandler handler = new JacksonTypeHandler(field.getType(), field);

        Object parsed = handler.parse(
                "{\"answer\":\"yes\",\"mode\":\"FREE_TEXT\",\"selectedOptions\":[\"a\"]}");

        ClarificationAnswerDTO answer =
                assertInstanceOf(ClarificationAnswerDTO.class, parsed);
        assertEquals("yes", answer.answer());
        assertEquals(List.of("a"), answer.selectedOptions());
    }
}
