package com.buukle.agent.capability.builtin.tool.device.spi;

import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecuteContext;
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecuteResult;
import com.buukle.agent.capability.builtin.tool.spi.CapabilityBuiltinToolSpi;

/**
 * A builtin tool whose execution happens on a user device.
 *
 * <p>It deliberately extends {@link CapabilityBuiltinToolSpi} so the runtime has one
 * tool contract; the {@code local} flag keeps it out of the server-side builtin catalog.
 */
public interface LocalToolCapabilitySpi extends CapabilityBuiltinToolSpi {

    @Override
    default boolean local() {
        return true;
    }

    LocalToolExecuteResult executeLocal(LocalToolExecuteContext context);
}
