import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';
import type { PageParams, PageResult } from './types';

type CapabilityPageParams = PageParams & { startTime?: string; endTime?: string };
type HubPageParams = PageParams & { scopeKind?: string };

export const capabilityApi = {
  mcpPage: (params: CapabilityPageParams) =>
    request<PageResult<any>>(API_PATHS.MCP, { params }),
  mcpDetail: (id: number) => request<any>(API_PATHS.MCP_DETAIL(id)),
  mcpCreate: (data: any) => request<any>(API_PATHS.MCP, { method: 'POST', data }),
  mcpUpdate: (id: number, data: any) =>
    request<any>(API_PATHS.MCP_DETAIL(id), { method: 'PUT', data }),
  mcpDelete: (id: number) => request<void>(API_PATHS.MCP_DETAIL(id), { method: 'DELETE' }),
  mcpTest: (id: number) => request<any>(API_PATHS.MCP_TEST(id), { method: 'POST' }),
  mcpSetAutoUpdate: (id: number, autoUpdate: boolean) =>
    request<any>(API_PATHS.MCP_AUTO_UPDATE(id), {
      method: 'PUT',
      data: { autoUpdate },
    }),
  mcpPublishState: (id: number) =>
    request<any>(API_PATHS.MCP_PUBLISH_STATE(id)),
  mcpTools: (id: number) => request<any[]>(API_PATHS.MCP_TOOLS(id)),
  mcpCallTool: (id: number, toolName: string, args: Record<string, unknown>) =>
    request<any>(API_PATHS.MCP_TOOL_CALL(id, toolName), { method: 'POST', data: args }),
  mcpPublish: (id: number, publishScope?: string) =>
    request<any>(API_PATHS.MCP_PUBLISH(id), {
      method: 'POST',
      params: publishScope ? { publishScope } : undefined,
    }),
  mcpWithdraw: (id: number) =>
    request<any>(API_PATHS.MCP_WITHDRAW(id), { method: 'POST' }),
  mcpHub: (params: HubPageParams) =>
    request<PageResult<any>>(API_PATHS.MCP_HUB, { params }),
  mcpHubDetail: (hubId: number) => request<any>(API_PATHS.MCP_HUB_DETAIL(hubId)),
  mcpHubFollowed: () => request<any[]>(API_PATHS.MCP_HUB_FOLLOWED),
  mcpHubFollow: (hubId: number) =>
    request<any>(API_PATHS.MCP_HUB_FOLLOW(hubId), { method: 'POST' }),
  mcpHubUnfollow: (hubId: number) =>
    request<any>(API_PATHS.MCP_HUB_FOLLOW(hubId), { method: 'DELETE' }),
  mcpHubInstall: (hubId: number, autoUpdate: boolean) =>
    request<any>(API_PATHS.MCP_HUB_INSTALL(hubId), { method: 'POST', data: { autoUpdate } }),
  mcpHubTakedown: (hubId: number) =>
    request<void>(API_PATHS.MCP_HUB_TAKEDOWN(hubId), { method: 'POST' }),

  skillPage: (params: CapabilityPageParams) =>
    request<PageResult<any>>(API_PATHS.SKILL, { params }),
  skillDetail: (id: number) => request<any>(API_PATHS.SKILL_DETAIL(id)),
  skillCreate: (data: any) => request<any>(API_PATHS.SKILL, { method: 'POST', data }),
  skillUpdate: (id: number, data: any) =>
    request<any>(API_PATHS.SKILL_DETAIL(id), { method: 'PUT', data }),
  skillDelete: (id: number) => request<void>(API_PATHS.SKILL_DETAIL(id), { method: 'DELETE' }),
  skillUpdateStatus: (id: number, status: string) =>
    request<any>(API_PATHS.SKILL_STATUS(id), { method: 'PUT', data: { status } }),
  skillPublish: (id: number, publishScope?: string) =>
    request<any>(API_PATHS.SKILL_PUBLISH(id), {
      method: 'POST',
      params: publishScope ? { publishScope } : undefined,
    }),
  skillWithdraw: (id: number) =>
    request<any>(API_PATHS.SKILL_WITHDRAW(id), { method: 'POST' }),
  skillPublishState: (id: number) => request<any>(API_PATHS.SKILL_PUBLISH_STATE(id)),
  skillSetAutoUpdate: (id: number, autoUpdate: boolean) =>
    request<any>(API_PATHS.SKILL_AUTO_UPDATE(id), { method: 'PUT', data: { autoUpdate } }),
  skillHub: (params: HubPageParams) =>
    request<PageResult<any>>(API_PATHS.SKILL_HUB, { params }),
  skillHubDetail: (hubId: number) => request<any>(API_PATHS.SKILL_HUB_DETAIL(hubId)),
  skillHubFollowed: () => request<any[]>(API_PATHS.SKILL_HUB_FOLLOWED),
  skillHubFollow: (hubId: number) =>
    request<any>(API_PATHS.SKILL_HUB_FOLLOW(hubId), { method: 'POST' }),
  skillHubUnfollow: (hubId: number) =>
    request<any>(API_PATHS.SKILL_HUB_FOLLOW(hubId), { method: 'DELETE' }),
  skillHubInstall: (hubId: number, autoUpdate: boolean) =>
    request<any>(API_PATHS.SKILL_HUB_INSTALL(hubId), { method: 'POST', data: { autoUpdate } }),
  skillHubTakedown: (hubId: number) =>
    request<void>(API_PATHS.SKILL_HUB_TAKEDOWN(hubId), { method: 'POST' }),

  cliPage: (params: CapabilityPageParams) =>
    request<PageResult<any>>(API_PATHS.CLI, { params }),
  cliDetail: (id: number) => request<any>(API_PATHS.CLI_DETAIL(id)),
  cliCreate: (data: any) => request<any>(API_PATHS.CLI, { method: 'POST', data }),
  cliUpdate: (id: number, data: any) => request<any>(API_PATHS.CLI_DETAIL(id), { method: 'PUT', data }),
  cliDelete: (id: number) => request<void>(API_PATHS.CLI_DETAIL(id), { method: 'DELETE' }),
  cliUpdateStatus: (id: number, status: string) =>
    request<any>(API_PATHS.CLI_STATUS(id), {
      method: 'PUT',
      data: { status },
    }),
  cliPublish: (id: number, publishScope?: string) =>
    request<any>(API_PATHS.CLI_PUBLISH(id), {
      method: 'POST',
      params: publishScope ? { publishScope } : undefined,
    }),
  cliWithdraw: (id: number) =>
    request<any>(API_PATHS.CLI_WITHDRAW(id), { method: 'POST' }),
  cliPublishState: (id: number) =>
    request<any>(API_PATHS.CLI_PUBLISH_STATE(id)),
  cliHub: (params: HubPageParams) =>
    request<PageResult<any>>(API_PATHS.CLI_HUB, { params }),
  cliHubDetail: (hubId: number) =>
    request<any>(API_PATHS.CLI_HUB_DETAIL(hubId)),
  cliHubFollowed: () => request<any[]>(API_PATHS.CLI_HUB_FOLLOWED),
  cliHubFollow: (hubId: number) =>
    request<any>(API_PATHS.CLI_HUB_FOLLOW(hubId), { method: 'POST' }),
  cliHubUnfollow: (hubId: number) =>
    request<any>(API_PATHS.CLI_HUB_FOLLOW(hubId), { method: 'DELETE' }),
  cliHubInstall: (hubId: number, autoUpdate: boolean) =>
    request<any>(API_PATHS.CLI_HUB_INSTALL(hubId), {
      method: 'POST',
      data: { autoUpdate },
    }),
  cliSetAutoUpdate: (id: number, autoUpdate: boolean) =>
    request<any>(API_PATHS.CLI_AUTO_UPDATE(id), {
      method: 'PUT',
      data: { autoUpdate },
    }),
  cliSyncNow: () =>
    request<any>(API_PATHS.CLI_SYNC_NOW, { method: 'POST' }),
  builtinList: () => request<any[]>(API_PATHS.BUILTIN),
  builtinPage: (params: PageParams) =>
    request<PageResult<any>>(API_PATHS.BUILTIN, { params }),
};
