import {
  extractToolLibraryView,
  isToolLibraryToolContent,
  TOOL_LIBRARY_ACTION,
} from '@/features/chat/toolLibraryModel';

describe('tool library model', () => {
  it('recognizes tool_lib calls', () => {
    expect(isToolLibraryToolContent({ toolName: 'builtin_28' })).toBe(true);
    expect(
      isToolLibraryToolContent({ displayNameEn: 'Tool Library' }),
    ).toBe(true);
    expect(isToolLibraryToolContent({ displayName: '工具库' })).toBe(true);
    expect(isToolLibraryToolContent({ toolName: 'builtin_27' })).toBe(false);
    expect(isToolLibraryToolContent(null)).toBe(false);
  });

  it('extracts search summaries from args, artifact and meta', () => {
    const view = extractToolLibraryView({
      toolName: 'builtin_28',
      args: JSON.stringify({ action: 'search', query: 'file', group: 'files' }),
      meta: { action: 'search', query: 'file', total: 2 },
      artifact: JSON.stringify({
        action: 'search',
        page: 1,
        pageSize: 10,
        total: 2,
        hasMore: true,
        tools: [
          {
            toolId: 'tool-a',
            name: 'file_read',
            displayName: '读取文件',
            group: 'files',
            description: 'Read a file',
            access: 'READ',
            loaded: false,
          },
          {
            toolId: 'tool-b',
            name: 'file_write',
            displayName: '写入文件',
            description: 'Write a file',
            access: 'WRITE',
            approvalRequired: true,
            loaded: true,
          },
        ],
      }),
    });

    expect(view).toMatchObject({
      action: TOOL_LIBRARY_ACTION.SEARCH,
      query: 'file',
      group: 'files',
      total: 2,
      page: 1,
      hasMore: true,
      error: '',
    });
    expect(view?.tools).toHaveLength(2);
    expect(view?.tools[0]).toMatchObject({
      toolId: 'tool-a',
      name: 'file_read',
      displayName: '读取文件',
      loaded: false,
      approvalRequired: false,
    });
    expect(view?.tools[1]).toMatchObject({
      toolId: 'tool-b',
      loaded: true,
      approvalRequired: true,
    });
  });

  it('extracts groups and loaded lists', () => {
    const groups = extractToolLibraryView({
      toolName: 'builtin_28',
      args: { action: 'groups' },
      artifact: {
        action: 'groups',
        groups: [
          { groupId: 'g1', name: '文件工具', toolCount: 5, loadedCount: 2 },
        ],
      },
    });
    expect(groups?.groups).toEqual([
      { groupId: 'g1', name: '文件工具', toolCount: 5, loadedCount: 2 },
    ]);

    const loaded = extractToolLibraryView({
      toolName: 'builtin_28',
      args: { action: 'loaded' },
      artifact: {
        action: 'loaded',
        total: 1,
        tools: [{ toolId: 't1', name: 'file_read', loaded: false }],
      },
    });
    expect(loaded?.tools[0]).toMatchObject({
      toolId: 't1',
      loaded: true,
    });
  });

  it('extracts load, unload and error results', () => {
    const load = extractToolLibraryView({
      toolName: 'builtin_28',
      args: { action: 'load', toolIds: ['t1', 't2'] },
      artifact: {
        action: 'load',
        loaded: [{ toolId: 't1', toolName: 'builtin_5', name: 'chrome' }],
        alreadyLoaded: ['t2'],
        failed: [{ toolId: 't3', error: 'tool_not_found' }],
        activeToolCount: 8,
        hint: 'Loaded tools are available from the next turn.',
      },
    });
    expect(load).toMatchObject({
      action: 'load',
      requested: 2,
      activeToolCount: 8,
      alreadyLoaded: ['t2'],
      hint: 'Loaded tools are available from the next turn.',
    });
    expect(load?.loaded[0]).toMatchObject({
      toolId: 't1',
      toolName: 'builtin_5',
      name: 'chrome',
    });
    expect(load?.failed[0]).toEqual({
      toolId: 't3',
      error: 'tool_not_found',
    });

    const unload = extractToolLibraryView({
      toolName: 'builtin_28',
      args: { action: 'unload', toolIds: ['t1'] },
      artifact: {
        action: 'unload',
        removed: 1,
        failed: [{ toolId: 'sys', error: 'system_tool_cannot_unload' }],
        activeToolCount: 6,
      },
    });
    expect(unload).toMatchObject({
      action: 'unload',
      removed: 1,
      activeToolCount: 6,
    });
    expect(unload?.failed[0].error).toBe('system_tool_cannot_unload');

    const error = extractToolLibraryView({
      toolName: 'builtin_28',
      args: { action: 'search' },
      artifact: {
        error: 'query_required',
        message: 'query is required for search',
      },
    });
    expect(error).toMatchObject({
      action: 'search',
      error: 'query_required',
      message: 'query is required for search',
    });
    expect(extractToolLibraryView({ toolName: 'builtin_3' })).toBeNull();
  });
});
