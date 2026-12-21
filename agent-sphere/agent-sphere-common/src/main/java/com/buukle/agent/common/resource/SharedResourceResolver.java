package com.buukle.agent.common.resource;

/**
 * Runtime resolution contract for shared resources.
 *
 * <p>Used by organization users, personal apps, completions, and external tasks that
 * need to access enterprise shared instances, routes, providers, or capabilities at
 * runtime. Implementations must validate the current tenant context and enterprise
 * boundary; resources owned by another enterprise or by another personal user must not
 * be returned.
 *
 * <p>Methods return {@code null} when the resource does not exist or is not accessible
 * from the current context. Background tasks must start a {@code TenantScope} carrying
 * complete tenant tree metadata before calling these methods.
 */
public interface SharedResourceResolver {

    /**
     * Resolves an enterprise shared instance for runtime use.
     *
     * @return resource reference, or null when missing or not accessible
     */
    SharedResourceRef resolveSharedInstanceForRuntime(Long instanceId);

    /**
     * Resolves an enterprise shared model route for runtime use.
     *
     * @return resource reference, or null when missing or not accessible
     */
    SharedResourceRef resolveSharedRouteForRuntime(Long routeId);

    /**
     * Resolves an enterprise shared model provider for runtime use.
     *
     * @return resource reference, or null when missing or not accessible
     */
    SharedResourceRef resolveSharedProviderForRuntime(Long providerId);

    /**
     * Resolves a shared capability for runtime use.
     *
     * @param capabilityType capability kind ({@link SharedResourceType#CAPABILITY_MCP},
     *                       {@link SharedResourceType#CAPABILITY_SKILL}, or
     *                       {@link SharedResourceType#CAPABILITY_CLI})
     * @param capabilityId local capability id
     * @return resource reference, or null when missing or not accessible
     */
    SharedResourceRef resolveSharedCapabilityForRuntime(SharedResourceType capabilityType,
                                                        Long capabilityId);

    /**
     * Resolves the effective default route for a personal conversation in a tenant.
     *
     * <p>The personal default route for {@code username} in {@code tenantId} takes
     * precedence; when absent, the enterprise default route of the tenant's enterprise
     * root is used. Personal routes of other users are never considered.
     *
     * @return resource reference, or null when neither default route exists
     */
    SharedResourceRef resolveDefaultRouteForPersonal(String username, Long tenantId);

    /**
     * Resolves only the enterprise default route for the given enterprise root tenant.
     *
     * <p>Used by completions, enterprise shared instances, group routers, project
     * assistants, and enterprise apps; personal default routes are never considered.
     *
     * @return resource reference, or null when no enterprise default route exists
     */
    SharedResourceRef resolveEnterpriseDefaultRoute(Long enterpriseRootId);
}
