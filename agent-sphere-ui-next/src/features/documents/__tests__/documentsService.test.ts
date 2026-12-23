const mockRequest = jest.fn();

jest.mock('@/services/http', () => ({
  request: (...args: unknown[]) => mockRequest(...args),
}));

let api: typeof import('@/services/agentSphere/documents').documentsApi;

describe('documentsApi contracts', () => {
  beforeAll(() => {
    api = require('@/services/agentSphere/documents').documentsApi;
  });

  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockResolvedValue({ records: [], total: 0 });
  });

  it('sends backend pagination and scope filters for list queries', async () => {
    await api.listMine({
      page: 2,
      size: 20,
      keyword: 'plan',
      folderId: 0,
    });
    expect(mockRequest).toHaveBeenCalledWith(
      expect.stringContaining('/artifacts/documents'),
      expect.objectContaining({
        params: {
          scope: 'mine',
          keyword: 'plan',
          folderId: 0,
          page: 2,
          size: 20,
        },
      }),
    );

    await api.listTeam({ page: 3, size: 20, keyword: 'team' });
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.stringContaining('/artifacts/documents'),
      expect.objectContaining({
        params: {
          scope: 'team',
          keyword: 'team',
          page: 3,
          size: 20,
        },
      }),
    );
  });

  it('uses instance and session endpoints with pagination', async () => {
    await api.listByInstance(8, { page: 1, size: 10, keyword: 'doc' });
    expect(mockRequest).toHaveBeenCalledWith(
      expect.stringContaining('/artifacts/documents/instances/8'),
      expect.objectContaining({
        params: { keyword: 'doc', page: 1, size: 10 },
      }),
    );

    await api.listBySession(9, { page: 2, size: 10 });
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.stringContaining('/artifacts/documents/sessions/9'),
      expect.objectContaining({
        params: { keyword: undefined, page: 2, size: 10 },
      }),
    );
  });

  it('calls shared endpoint without authentication', async () => {
    mockRequest.mockResolvedValue({ id: 1, title: 'Shared' });
    const result = await api.getShared('token-1');
    expect(result.title).toBe('Shared');
    expect(mockRequest).toHaveBeenCalledWith(
      expect.stringContaining('/artifacts/documents/shared/token-1'),
      expect.objectContaining({ skipAuth: true }),
    );
  });

  it('calls folder, comment, move and share endpoints', async () => {
    mockRequest.mockResolvedValue(undefined);
    await api.deleteFolder(4, 'purge');
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.stringContaining('/artifacts/documents/folders/4'),
      expect.objectContaining({
        method: 'DELETE',
        params: { mode: 'purge' },
      }),
    );

    await api.moveDocument(5, null);
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.stringContaining('/artifacts/documents/5/folder'),
      expect.objectContaining({
        method: 'PATCH',
        data: { folderId: null },
      }),
    );

    await api.updateComment(6, 'updated');
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.stringContaining('/artifacts/documents/comments/6'),
      expect.objectContaining({
        method: 'PATCH',
        data: { content: 'updated' },
      }),
    );

    await api.createShare(7);
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.stringContaining('/artifacts/documents/7/share'),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
