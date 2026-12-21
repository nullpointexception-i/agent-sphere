import { HUB_KIND, RESOURCE_SCOPE } from '@/constants/status';
import { HUB_PAGE_SIZE } from '../hub.constants';

const mockCapabilityApi = {
  mcpHub: jest.fn(),
  skillHub: jest.fn(),
  cliHub: jest.fn(),
  mcpHubFollow: jest.fn(),
  skillHubFollow: jest.fn(),
  cliHubFollow: jest.fn(),
  mcpHubUnfollow: jest.fn(),
  skillHubUnfollow: jest.fn(),
  cliHubUnfollow: jest.fn(),
  mcpHubInstall: jest.fn(),
  skillHubInstall: jest.fn(),
  cliHubInstall: jest.fn(),
};

jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: mockCapabilityApi,
}));

const {
  fetchHubPage,
  followHubEntry,
  installHubEntry,
  unfollowHubEntry,
} = require('../hubApi') as typeof import('../hubApi');

const HUB_ID = 42;
const HUB_PARAMS = {
  page: 1,
  size: HUB_PAGE_SIZE,
  keyword: 'demo',
  scopeKind: RESOURCE_SCOPE.ENTERPRISE,
};

describe('hub api dispatch', () => {
  beforeEach(() => {
    for (const mockFn of Object.values(mockCapabilityApi)) {
      mockFn.mockReset();
      mockFn.mockResolvedValue(undefined);
    }
  });

  it('queries each hub kind through its backend endpoint', async () => {
    await fetchHubPage(HUB_KIND.MCP, HUB_PARAMS);
    expect(mockCapabilityApi.mcpHub).toHaveBeenCalledWith(HUB_PARAMS);

    await fetchHubPage(HUB_KIND.SKILL, HUB_PARAMS);
    expect(mockCapabilityApi.skillHub).toHaveBeenCalledWith(HUB_PARAMS);

    await fetchHubPage(HUB_KIND.CLI, HUB_PARAMS);
    expect(mockCapabilityApi.cliHub).toHaveBeenCalledWith(HUB_PARAMS);
  });

  it('follows and unfollows through the matching hub endpoints', async () => {
    for (const kind of [HUB_KIND.MCP, HUB_KIND.SKILL, HUB_KIND.CLI]) {
      await followHubEntry(kind, HUB_ID);
      await unfollowHubEntry(kind, HUB_ID);
    }
    expect(mockCapabilityApi.mcpHubFollow).toHaveBeenCalledWith(HUB_ID);
    expect(mockCapabilityApi.skillHubFollow).toHaveBeenCalledWith(HUB_ID);
    expect(mockCapabilityApi.cliHubFollow).toHaveBeenCalledWith(HUB_ID);
    expect(mockCapabilityApi.mcpHubUnfollow).toHaveBeenCalledWith(HUB_ID);
    expect(mockCapabilityApi.skillHubUnfollow).toHaveBeenCalledWith(HUB_ID);
    expect(mockCapabilityApi.cliHubUnfollow).toHaveBeenCalledWith(HUB_ID);
  });

  it('passes the auto-update option when installing hub entries', async () => {
    await installHubEntry(HUB_KIND.MCP, HUB_ID, true);
    await installHubEntry(HUB_KIND.SKILL, HUB_ID, false);
    await installHubEntry(HUB_KIND.CLI, HUB_ID, true);

    expect(mockCapabilityApi.mcpHubInstall).toHaveBeenCalledWith(HUB_ID, true);
    expect(mockCapabilityApi.skillHubInstall).toHaveBeenCalledWith(
      HUB_ID,
      false,
    );
    expect(mockCapabilityApi.cliHubInstall).toHaveBeenCalledWith(HUB_ID, true);
  });
});
