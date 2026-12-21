package com.buukle.agent.capability.cli.service;

import com.baomidou.mybatisplus.extension.service.IService;
import com.buukle.agent.capability.cli.domain.CapabilityCli;
import com.buukle.agent.capability.cli.dtvo.enums.CliSyncOutcome;
import com.buukle.agent.capability.cli.spi.CapabilityCliSpi;

public interface CapabilityCliService extends IService<CapabilityCli>, CapabilityCliSpi {

    /**
     * Synchronizes one hub-installed local copy with the current hub snapshot and returns
     * the specific outcome.
     */
    CliSyncOutcome syncWithOutcome(CapabilityCli copy);
}
