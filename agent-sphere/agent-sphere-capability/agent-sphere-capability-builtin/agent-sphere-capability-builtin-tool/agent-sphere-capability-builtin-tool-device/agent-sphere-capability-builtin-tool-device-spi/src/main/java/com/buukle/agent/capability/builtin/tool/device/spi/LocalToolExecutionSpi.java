package com.buukle.agent.capability.builtin.tool.device.spi;

/** Executes a local tool by routing it to the owning desktop runtime. */
import com.buukle.agent.capability.builtin.tool.device.dtvo.LocalToolExecutionRequest;

public interface LocalToolExecutionSpi {

    /**
     * @return the tool result as a JSON string, in the same shape normal tool results use.
     */
    String execute(LocalToolExecutionRequest request);
}
