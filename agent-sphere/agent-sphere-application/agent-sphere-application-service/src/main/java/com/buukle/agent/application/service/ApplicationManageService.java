package com.buukle.agent.application.service;

import com.buukle.agent.application.dtvo.ApplicationMemberRoleDTO;
import com.buukle.agent.application.dtvo.ApplicationMemberVO;
import com.buukle.agent.application.dtvo.ApplicationSceneValidateDTO;
import com.buukle.agent.application.dtvo.ApplicationSceneValidationVO;
import com.buukle.agent.application.dtvo.ApplicationSceneVO;
import com.buukle.agent.application.dtvo.ApplicationVO;
import com.buukle.agent.application.dtvo.CreateApplicationDTO;
import com.buukle.agent.application.dtvo.CreateApplicationSceneDTO;
import com.buukle.agent.common.util.PageResult;

import java.util.List;

/** Administrative application and scene management. */
public interface ApplicationManageService {

    PageResult<ApplicationVO> page(String keyword, String appType, String status,
                                   String visibility, Long ownerUserId,
                                   Boolean includeSystem, int page, int pageSize);

    default PageResult<ApplicationVO> page(String keyword, String appType, String status,
                                           String visibility, String ownerScope,
                                           Long ownerUserId, Boolean includeSystem,
                                           int page, int pageSize) {
        return page(keyword, appType, status, visibility, ownerUserId, includeSystem, page, pageSize);
    }

    ApplicationVO detail(Long id);

    Long create(CreateApplicationDTO dto);

    void update(Long id, CreateApplicationDTO dto);

    void changeStatus(Long id, String status);

    void delete(Long id);

    List<ApplicationMemberVO> members(Long applicationId);

    void addMember(Long applicationId, Long userId, String memberRole);

    void updateMemberRole(Long applicationId, Long userId, ApplicationMemberRoleDTO dto);

    void removeMember(Long applicationId, Long userId);

    List<ApplicationSceneVO> scenes(Long applicationId, boolean includeDisabled);

    Long createScene(Long applicationId, CreateApplicationSceneDTO dto);

    void updateScene(Long sceneId, CreateApplicationSceneDTO dto);

    void changeSceneStatus(Long sceneId, String status);

    void deleteScene(Long sceneId);

    ApplicationSceneValidationVO validateScene(Long applicationId, Long sceneId,
                                               ApplicationSceneValidateDTO dto);
}
