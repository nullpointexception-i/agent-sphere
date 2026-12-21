import { HUB_KIND, type HubKind } from '@/constants/status';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import type { PageResult } from '@/services/agentSphere/types';
import type { HubEntry, HubQueryParams } from './hub.types';

export function fetchHubPage(
  kind: HubKind,
  params: HubQueryParams,
): Promise<PageResult<HubEntry>> {
  if (kind === HUB_KIND.MCP) return capabilityApi.mcpHub(params);
  if (kind === HUB_KIND.SKILL) return capabilityApi.skillHub(params);
  return capabilityApi.cliHub(params);
}

export function followHubEntry(
  kind: HubKind,
  hubId: number,
): Promise<unknown> {
  if (kind === HUB_KIND.MCP) return capabilityApi.mcpHubFollow(hubId);
  if (kind === HUB_KIND.SKILL) return capabilityApi.skillHubFollow(hubId);
  return capabilityApi.cliHubFollow(hubId);
}

export function unfollowHubEntry(
  kind: HubKind,
  hubId: number,
): Promise<unknown> {
  if (kind === HUB_KIND.MCP) return capabilityApi.mcpHubUnfollow(hubId);
  if (kind === HUB_KIND.SKILL) return capabilityApi.skillHubUnfollow(hubId);
  return capabilityApi.cliHubUnfollow(hubId);
}

export function installHubEntry(
  kind: HubKind,
  hubId: number,
  autoUpdate: boolean,
): Promise<unknown> {
  if (kind === HUB_KIND.MCP) {
    return capabilityApi.mcpHubInstall(hubId, autoUpdate);
  }
  if (kind === HUB_KIND.SKILL) {
    return capabilityApi.skillHubInstall(hubId, autoUpdate);
  }
  return capabilityApi.cliHubInstall(hubId, autoUpdate);
}
