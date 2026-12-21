package com.buukle.agent.capability.cli.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.buukle.agent.capability.cli.dtvo.vo.CliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubCliVO;
import com.buukle.agent.capability.cli.dtvo.vo.HubPublishStateVO;

import java.util.List;

/**
 * CLI Hub service: publish a local CLI into a PLATFORM / ENTERPRISE hub, browse visible
 * entries, follow them, or install personal copies.
 */
public interface CliHubService {

    /**
     * Publishes (or re-publishes) the caller's own local CLI. Every call increments the hub
     * version.
     */
    HubCliVO publish(Long cliId, String publishScope);

    default HubCliVO publish(Long cliId) {
        return publish(cliId, null);
    }

    /** Withdraws the hub entry published from the caller's local CLI. */
    void withdraw(Long cliId);

    /** Publish state of the caller's local CLI. */
    HubPublishStateVO publishState(Long cliId);

    /** Visible hub entries filtered by an explicit scope kind (PLATFORM / ENTERPRISE). */
    IPage<HubCliVO> pageHubClis(int page, int size, String keyword, String scopeKind);

    default IPage<HubCliVO> pageHubClis(int page, int size, String keyword) {
        return pageHubClis(page, size, keyword, null);
    }

    /** One visible hub entry. */
    HubCliVO getHub(Long hubId);

    /** Hub entries followed by the current user. */
    List<HubCliVO> listFollowed();

    /** Subscribes to a visible hub entry without creating a local copy. */
    void follow(Long hubId);

    /** Removes the subscription; installed copies are unaffected. */
    void unfollow(Long hubId);

    /** Installs a visible hub entry as a personal local copy. */
    CliVO install(Long hubId, Boolean autoUpdate);
}
