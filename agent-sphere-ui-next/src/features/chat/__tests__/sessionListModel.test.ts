import {
  buildSessionPageNav,
  loadSessionPage,
  sessionListQueryKey,
} from '@/features/chat/sessionListModel';

describe('session list model', () => {
  it('builds tenant-scoped session list query keys', () => {
    const keyA = sessionListQueryKey(2, 7, 'alpha', 1);
    const keyB = sessionListQueryKey(3, 7, 'alpha', 1);
    expect(keyA).toEqual(['tenant', 2, 'session-search', 7, 'alpha', 1]);
    expect(keyA).not.toEqual(keyB);
    expect(sessionListQueryKey(undefined, undefined, '', 1)).toEqual([
      'tenant',
      0,
      'session-search',
      '',
      '',
      1,
    ]);
  });

  it('loads instance-filtered backend pages with next-page detection', async () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      agentInstanceId: index % 2 === 1 ? 2 : 1,
    }));
    const calls: Array<{ offset: number; limit: number; keyword?: string }> =
      [];
    const fetchPage = async (params: {
      offset: number;
      limit: number;
      keyword?: string;
    }) => {
      calls.push(params);
      return rows.slice(params.offset, params.offset + params.limit);
    };

    const first = await loadSessionPage({
      fetchPage,
      instanceId: 2,
      keyword: '',
      page: 1,
      pageSize: 3,
    });
    expect(first.items.map((item) => item.id)).toEqual([2, 4, 6]);
    expect(first.hasNext).toBe(true);
    expect(first.total).toBe(6);
    expect(first.totalPages).toBe(2);
    expect(calls[0]).toMatchObject({ offset: 0, limit: 50 });

    const second = await loadSessionPage({
      fetchPage,
      instanceId: 2,
      keyword: '',
      page: 2,
      pageSize: 3,
    });
    expect(second.items.map((item) => item.id)).toEqual([8, 10, 12]);
    expect(second.hasNext).toBe(false);
    expect(second.totalPages).toBe(2);
  });

  it('builds compact numbered page navigation with total pages', () => {
    expect(buildSessionPageNav(1, 2)).toEqual([1, 2]);
    expect(buildSessionPageNav(2, 3)).toEqual([1, 2, 3]);
    expect(buildSessionPageNav(5, 10)).toEqual([
      1,
      'ellipsis',
      3,
      4,
      5,
      6,
      7,
      'ellipsis',
      10,
    ]);
    expect(buildSessionPageNav(10, 10)).toEqual([1, 'ellipsis', 8, 9, 10]);
  });
});
