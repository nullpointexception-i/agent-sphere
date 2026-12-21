package com.buukle.agent.sso.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.buukle.agent.sso.dtvo.dto.CreateIdentityProviderDTO;
import com.buukle.agent.sso.dtvo.dto.UpdateIdentityProviderDTO;
import com.buukle.agent.sso.dtvo.vo.IdentityProviderVO;
import com.buukle.agent.sso.dtvo.vo.ResourceTemplateVO;

import java.util.List;

public interface IdentityProviderService {

    IdentityProviderVO createProvider(CreateIdentityProviderDTO dto);

    IdentityProviderVO getProvider(Long id);

    List<IdentityProviderVO> listProviders(String keyword);

    /** Backend-paginated identity providers scoped to the caller's platform or enterprise. */
    IPage<IdentityProviderVO> pageProviders(int page, int size, String keyword);

    IdentityProviderVO updateProvider(Long id, UpdateIdentityProviderDTO dto);

    void deleteProvider(Long id);

    void setEnabled(Long id, Boolean enabled);

    void testConnection(Long id);

    ResourceTemplateVO getDefaultResourceTemplate();
}