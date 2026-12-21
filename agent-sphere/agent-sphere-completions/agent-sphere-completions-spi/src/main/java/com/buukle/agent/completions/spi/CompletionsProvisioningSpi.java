package com.buukle.agent.completions.spi;

import com.buukle.agent.completions.dtvo.TenantCompletionProvisionDTO;

/**
 * Idempotent default completion provisioning used by tenant resource initialization.
 */
public interface CompletionsProvisioningSpi {

    /**
     * Ensures one default completion exists in the current tenant scope.
     *
     * @return created completion id, or null when an equivalent completion already exists
     */
    Long ensureTenantCompletion(TenantCompletionProvisionDTO dto);
}
