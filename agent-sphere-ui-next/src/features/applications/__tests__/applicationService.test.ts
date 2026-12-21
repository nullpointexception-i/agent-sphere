import { API_PATHS } from '@/constants/endpoints';
import { PAGINATION } from '@/constants/pagination';
import { RESOURCE_SCOPE } from '@/constants/status';

const mockRequest = jest.fn();

jest.mock('@/services/http', () => ({
  request: (...args: unknown[]) => mockRequest(...args),
}));

const { applicationApi, applicationSceneInstancePath } = require(
  '@/services/agentSphere/applications',
) as typeof import('@/services/agentSphere/applications');

const APP_ID = 42;
const SCENE_ID = 7;
const INSTANCE_ID = 99;
const SCENE_INSTANCE_SEGMENT = 'instance';
const SCENE_CANDIDATES_SEGMENT = 'candidates';

describe('application service contracts', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockResolvedValue(undefined);
  });

  it('passes ownerScope to management paging without legacy visibility', async () => {
    await applicationApi.manageApps({
      page: PAGINATION.DEFAULT_PAGE,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
      keyword: 'demo',
      ownerScope: RESOURCE_SCOPE.ENTERPRISE,
      includeSystem: false,
    });

    expect(mockRequest).toHaveBeenLastCalledWith(
      API_PATHS.APPLICATION_MANAGE_APPS,
      {
        params: {
          page: PAGINATION.DEFAULT_PAGE,
          pageSize: PAGINATION.COMPACT_PAGE_SIZE,
          keyword: 'demo',
          ownerScope: RESOURCE_SCOPE.ENTERPRISE,
          includeSystem: false,
        },
      },
    );
    const params = mockRequest.mock.calls[0][1].params as Record<
      string,
      unknown
    >;
    expect(params).not.toHaveProperty('visibility');
  });

  it('wires scene instance binding endpoints to the management scene base path', async () => {
    const base = API_PATHS.APPLICATION_MANAGE_SCENES(APP_ID);
    const instancePath = `${base}/${SCENE_ID}/${SCENE_INSTANCE_SEGMENT}`;
    expect(applicationSceneInstancePath(APP_ID, SCENE_ID)).toBe(instancePath);

    await applicationApi.manageSceneInstance(APP_ID, SCENE_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(instancePath);

    await applicationApi.manageSceneInstanceCandidates(APP_ID, SCENE_ID);
    expect(mockRequest).toHaveBeenLastCalledWith(
      `${instancePath}/${SCENE_CANDIDATES_SEGMENT}`,
    );

    await applicationApi.manageBindSceneInstance(
      APP_ID,
      SCENE_ID,
      INSTANCE_ID,
    );
    expect(mockRequest).toHaveBeenLastCalledWith(instancePath, {
      method: 'PUT',
      data: { instanceId: INSTANCE_ID },
    });
  });
});
