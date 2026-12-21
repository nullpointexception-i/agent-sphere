import { API_PATHS } from '@/constants/endpoints';
import { CAPABILITY_STATUS } from '@/constants/status';

const mockRequest = jest.fn();

jest.mock('@/services/http', () => ({
  request: (...args: unknown[]) => mockRequest(...args),
}));

const { capabilityApi } = require(
  '@/services/agentSphere/capabilities',
) as typeof import('@/services/agentSphere/capabilities');

describe('capability contract supplements', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockResolvedValue(undefined);
  });

  it('wires MCP publish-state and auto-update endpoints', async () => {
    await capabilityApi.mcpPublishState(12);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.MCP_PUBLISH_STATE(12),
    );

    await capabilityApi.mcpSetAutoUpdate(12, true);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.MCP_AUTO_UPDATE(12),
      { method: 'PUT', data: { autoUpdate: true } },
    );
  });

  it('wires CLI status updates', async () => {
    await capabilityApi.cliUpdateStatus(7, CAPABILITY_STATUS.DISABLED);
    expect(mockRequest).toHaveBeenLastCalledWith(API_PATHS.CLI_STATUS(7), {
      method: 'PUT',
      data: { status: CAPABILITY_STATUS.DISABLED },
    });
  });
});
