package com.buukle.agent.bootstrap.controller;

import com.buukle.agent.capability.builtin.dtvo.enums.BuiltinToolEnum;
import com.buukle.agent.capability.builtin.tool.docwrite.tool.CapabilityBuiltinToolDocOperation;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class BuiltinToolPolicyTest {

    @Test
    void chromeIsMixedL1AndCompressed() {
        BuiltinToolEnum chrome = BuiltinToolEnum.CHROME;
        assertEquals("READ_WRITE", chrome.getAccessMode().name());
        assertEquals("L1", chrome.getSecurityLevel().name());
        assertTrue(chrome.isCompressEnabled());
    }

    @Test
    void writeToolsUseExpectedSecurity() {
        assertEquals("WRITE", BuiltinToolEnum.DOCWRITE.getAccessMode().name());
        assertEquals("L1", BuiltinToolEnum.DOCWRITE.getSecurityLevel().name());
        assertEquals("READ", BuiltinToolEnum.DOC_READ.getAccessMode().name());
        assertEquals("L1", BuiltinToolEnum.DOC_READ.getSecurityLevel().name());
        assertEquals("WRITE", BuiltinToolEnum.SKILL_MANAGE.getAccessMode().name());
        assertEquals("L2", BuiltinToolEnum.SKILL_MANAGE.getSecurityLevel().name());
        assertFalse(BuiltinToolEnum.SKILL_LIBRARY.isCompressEnabled());
    }

    @Test
    void toolLibraryIsReadOnlyL1() {
        BuiltinToolEnum toolLib = BuiltinToolEnum.TOOL_LIBRARY;
        assertEquals(28, toolLib.getId());
        assertEquals("READ", toolLib.getAccessMode().name());
        assertEquals("L1", toolLib.getSecurityLevel().name());
        assertFalse(toolLib.isCompressEnabled());
    }

    @Test
    void docWriteMustBeBoundExplicitly() {
        assertTrue(new CapabilityBuiltinToolDocOperation(null, null).needConfig());
    }
}
