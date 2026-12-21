package com.buukle.agent.capability.cli.spi;

import com.buukle.agent.capability.cli.dtvo.vo.CliVO;

import java.util.List;

/** Read-only access to CLI Hub entries for runtime consumers. */
public interface CliHubSpi {

    List<CliVO> listHubClisByIds(List<Long> hubIds);

    CliVO getHubCli(Long hubId);
}
