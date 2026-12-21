package com.buukle.agent.model.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.buukle.agent.model.domain.AgentModelRoute;
import com.buukle.agent.model.dtvo.vo.ModelRouteVO;
import com.buukle.agent.model.spi.RouteSpi;

import java.util.List;

public interface RouteService extends IService<AgentModelRoute>, RouteSpi {

    /** Make this route the owner's default, clearing any previous default. */
    ModelRouteVO setDefault(Long id);

    /** Explicit-scope route list: USER (own routes) or ENTERPRISE (enterprise shared). */
    List<ModelRouteVO> listAllRoutes(String keyword, String scope);

    /** Explicit-scope routes for one provider: USER (own) or ENTERPRISE (enterprise shared). */
    List<ModelRouteVO> listRoutesByProvider(Long providerId, String keyword, String scope);

    /** Personal default route for a user in a tenant, falling back to the enterprise default. */
    ModelRouteVO resolveDefaultRouteForPersonal(String username, Long tenantId);

    /** Enterprise shared default route; personal default routes are never considered. */
    ModelRouteVO resolveEnterpriseDefaultRoute(Long enterpriseRootId);
}
