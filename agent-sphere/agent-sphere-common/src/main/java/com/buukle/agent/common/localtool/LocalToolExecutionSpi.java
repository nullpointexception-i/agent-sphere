package com.buukle.agent.common.localtool;

/** Executes a local tool by routing it to the owning desktop runtime. */
public interface LocalToolExecutionSpi {

    /**
     * @return the tool result as a JSON string, in the same shape normal tool results use.
     */
    String execute(LocalToolExecutionRequest request);
}
