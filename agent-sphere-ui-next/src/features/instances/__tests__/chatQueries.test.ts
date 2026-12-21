import { RESOURCE_SCOPE } from '@/constants/status';

const mockListMine = jest.fn();
const mockRoutes = jest.fn();

jest.mock('@/services/agentSphere/instances', () => ({
  instanceApi: {
    listMine: (...args: unknown[]) => mockListMine(...args),
  },
}));
jest.mock('@/services/agentSphere/models', () => ({
  modelApi: {
    routes: (...args: unknown[]) => mockRoutes(...args),
  },
}));

const { fetchPersonalChatInstances, fetchPersonalModelRoutes } = require(
  '@/features/instances/chatQueries',
) as typeof import('@/features/instances/chatQueries');

describe('chat instance queries', () => {
  beforeEach(() => {
    mockListMine.mockReset();
    mockRoutes.mockReset();
    mockListMine.mockResolvedValue([]);
    mockRoutes.mockResolvedValue([]);
  });

  it('loads chat instances from the personal instance endpoint', async () => {
    const options = { signal: new AbortController().signal };
    await fetchPersonalChatInstances(options);
    expect(mockListMine).toHaveBeenCalledWith(options);
  });

  it('loads subtitle routes with the personal USER scope only', async () => {
    const options = { signal: new AbortController().signal };
    await fetchPersonalModelRoutes(options);
    expect(mockRoutes).toHaveBeenCalledWith(
      { scope: RESOURCE_SCOPE.USER },
      options,
    );
  });
});
