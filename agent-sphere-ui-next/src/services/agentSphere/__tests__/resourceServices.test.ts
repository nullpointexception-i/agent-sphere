import { API_PATHS } from '@/constants/endpoints';
import { PAGINATION } from '@/constants/pagination';
import { RESOURCE_SCOPE } from '@/constants/status';

const mockRequest = jest.fn();

jest.mock('../../http', () => ({
  request: (...args: unknown[]) => mockRequest(...args),
}));

const { capabilityApi } = require(
  '@/services/agentSphere/capabilities',
) as typeof import('@/services/agentSphere/capabilities');
const { instanceApi } = require(
  '@/services/agentSphere/instances',
) as typeof import('@/services/agentSphere/instances');
const { modelApi } = require(
  '@/services/agentSphere/models',
) as typeof import('@/services/agentSphere/models');

const TARGET_ID = 42;
const HUB_ID = 77;
const PAGE_PARAMS = {
  page: PAGINATION.DEFAULT_PAGE,
  size: PAGINATION.DEFAULT_PAGE_SIZE,
};

describe('resource ownership service contracts', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockResolvedValue(undefined);
  });

  it('wires CLI hub, publish, auto-update, and sync methods to API paths', async () => {
    await capabilityApi.cliPublish(TARGET_ID, RESOURCE_SCOPE.ENTERPRISE);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_PUBLISH(TARGET_ID),
      {
        method: 'POST',
        params: { publishScope: RESOURCE_SCOPE.ENTERPRISE },
      },
    );

    await capabilityApi.cliPublish(TARGET_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_PUBLISH(TARGET_ID),
      { method: 'POST', params: undefined },
    );

    await capabilityApi.cliWithdraw(TARGET_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_WITHDRAW(TARGET_ID),
      { method: 'POST' },
    );

    await capabilityApi.cliPublishState(TARGET_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_PUBLISH_STATE(TARGET_ID),
    );

    const hubParams = {
      ...PAGE_PARAMS,
      keyword: 'cli',
      scopeKind: RESOURCE_SCOPE.ENTERPRISE,
    };
    await capabilityApi.cliHub(hubParams);
    expect(mockRequest).toHaveBeenLastCalledWith(API_PATHS.CLI_HUB, {
      params: hubParams,
    });

    await capabilityApi.cliHubDetail(HUB_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_HUB_DETAIL(HUB_ID),
    );

    await capabilityApi.cliHubFollowed();
    expect(mockRequest).toHaveBeenLastCalledWith(API_PATHS.CLI_HUB_FOLLOWED);

    await capabilityApi.cliHubFollow(HUB_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_HUB_FOLLOW(HUB_ID),
      { method: 'POST' },
    );

    await capabilityApi.cliHubUnfollow(HUB_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_HUB_FOLLOW(HUB_ID),
      { method: 'DELETE' },
    );

    await capabilityApi.cliHubInstall(HUB_ID, true);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_HUB_INSTALL(HUB_ID),
      { method: 'POST', data: { autoUpdate: true } },
    );

    await capabilityApi.cliSetAutoUpdate(TARGET_ID, false);
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.CLI_AUTO_UPDATE(TARGET_ID),
      { method: 'PUT', data: { autoUpdate: false } },
    );

    await capabilityApi.cliSyncNow();
    expect(mockRequest).toHaveBeenLastCalledWith(API_PATHS.CLI_SYNC_NOW, {
      method: 'POST',
    });
  });

  it('passes an explicit scope to model providers and routes', async () => {
    await modelApi.providers('gpt', undefined, RESOURCE_SCOPE.USER);
    expect(mockRequest).toHaveBeenLastCalledWith(API_PATHS.MODEL_PROVIDERS, {
      params: { keyword: 'gpt', scope: RESOURCE_SCOPE.USER },
    });

    await modelApi.providers(undefined, { scope: RESOURCE_SCOPE.ENTERPRISE });
    expect(mockRequest).toHaveBeenLastCalledWith(API_PATHS.MODEL_PROVIDERS, {
      params: { keyword: undefined, scope: RESOURCE_SCOPE.ENTERPRISE },
    });

    await modelApi.routes({ scope: RESOURCE_SCOPE.ENTERPRISE });
    expect(mockRequest).toHaveBeenLastCalledWith(API_PATHS.MODEL_ROUTES, {
      params: { scope: RESOURCE_SCOPE.ENTERPRISE },
    });
  });

  it('exposes listMine on the personal instance endpoint', async () => {
    await instanceApi.listMine();
    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.INSTANCES_ALL,
      undefined,
    );
  });
});
