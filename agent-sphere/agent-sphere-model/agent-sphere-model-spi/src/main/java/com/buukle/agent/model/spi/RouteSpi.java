package com.buukle.agent.model.spi;

import com.buukle.agent.model.dtvo.dto.CreateRouteDTO;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;

import java.util.List;

public interface RouteSpi {
    ModelRouteVO createRoute(CreateRouteDTO dto);

    ModelRouteVO getRoute(Long id);

    /**
     * Internal/runtime route lookup that bypasses personal-owner matching after the caller has
     * validated the session/instance. Still tenant-scoped. UI/admin paths must use {@link #getRoute(Long)}.
     */
    ModelRouteVO getRouteForRuntime(Long id);

    /**
     * Personal default route for the current user, falling back to the enterprise default
     * route when no personal default exists.
     */
    ModelRouteVO getDefaultRoute();

    /** Personal default route for the given username; enterprise routes are ignored. */
    ModelRouteVO getUserDefaultRoute(String username);

    /** Enterprise shared default route for the given enterprise root tenant; personal routes are ignored. */
    ModelRouteVO getTenantDefaultRoute(Long tenantId);

    /** Internal/runtime routes for one provider; personal UI lists use the explicit scope query. */
    List<ModelRouteVO> listRoutesByProvider(Long providerId, String keyword);

    ModelRouteVO updateRoute(Long id, CreateRouteDTO dto);

    void deleteRoute(Long id);

    /** Internal/runtime enterprise shared routes; personal UI lists use the explicit scope query. */
    List<ModelRouteVO> listAllRoutes(String keyword);

    /** Enterprise shared routes for enterprise administrators or platform administrators. */
    List<ModelRouteVO> listSystemRoutes();
}
