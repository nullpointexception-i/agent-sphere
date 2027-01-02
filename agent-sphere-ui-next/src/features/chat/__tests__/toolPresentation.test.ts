import {
  buildToolPresentation,
  resolveToolVisualKey,
  toolDurationMs,
  toolVisualKeyFromContent,
} from '../toolPresentation';

const t = (id: string) => id;

describe('tool presentation', () => {
  it('reads duration from standardized meta first', () => {
    expect(
      toolDurationMs({ durationMs: 900, meta: { durationMs: 1200 } }),
    ).toBe(1200);
    expect(toolDurationMs({ durationMs: 900, meta: {} })).toBe(900);
    expect(toolDurationMs({ meta: { durationMs: '300' } })).toBe(300);
    expect(toolDurationMs(null)).toBeNull();
  });

  it('describes browser navigation with target and metadata', () => {
    const presentation = buildToolPresentation(
      {
        toolName: 'builtin_5',
        meta: {
          action: 'navigate',
          url: 'https://example.com/page',
          host: 'example.com',
          title: 'Example page',
          method: 'CDP',
          resultType: 'snapshot',
        },
      },
      t,
    );

    expect(presentation.visual).toBe('browser');
    expect(presentation.summary).toBe('chat.toolSummary.browser.navigate');
    expect(presentation.target).toBe('https://example.com/page');
    expect(presentation.details).toContain('chat.toolMetric.method');
    expect(presentation.details).toContain('chat.toolMetric.resultType');
    expect(presentation.details).toContain('chat.toolMetric.title');
  });

  it('describes browser element actions from args fallback', () => {
    const presentation = buildToolPresentation(
      {
        toolName: 'builtin_5',
        args: JSON.stringify({
          action: 'click',
          selector: '#submit',
        }),
      },
      t,
    );

    expect(presentation.summary).toBe('chat.toolSummary.browser.click');
    expect(presentation.target).toBe('#submit');
  });

  it('describes local shell commands with command and result metrics', () => {
    const presentation = buildToolPresentation(
      {
        toolName: 'local_shell',
        meta: {
          command: 'npm test',
          cwd: 'web',
          exitCode: 0,
          firstLine: 'All tests passed',
          durationMs: 2500,
        },
      },
      t,
    );

    expect(presentation.visual).toBe('shell');
    expect(presentation.summary).toBe('chat.toolSummary.shell.run');
    expect(presentation.target).toBe('npm test');
    expect(presentation.details).toContain('chat.toolMetric.exitCode');
    expect(presentation.details).toContain('chat.toolMetric.cwd');
    expect(presentation.details).toContain('All tests passed');
  });

  it('falls back to argv for local shell commands', () => {
    const presentation = buildToolPresentation(
      {
        toolName: 'local_shell_background',
        args: JSON.stringify({ argv: ['npm', 'run', 'dev'], cwd: 'web' }),
      },
      t,
    );

    expect(presentation.summary).toBe('chat.toolSummary.shell.background');
    expect(presentation.target).toBe('npm run dev');
  });

  it('describes desktop actions and apps', () => {
    const launch = buildToolPresentation(
      {
        toolName: 'local_computer',
        args: JSON.stringify({ action: 'launchApp', app: 'notepad' }),
      },
      t,
    );
    expect(launch.visual).toBe('desktop');
    expect(launch.summary).toBe('chat.toolSummary.desktop.launchApp');
    expect(launch.target).toBe('notepad');

    const click = buildToolPresentation(
      {
        toolName: 'local_computer',
        args: JSON.stringify({ action: 'click', x: 120, y: 340 }),
      },
      t,
    );
    expect(click.summary).toBe('chat.toolSummary.desktop.click');
    expect(click.target).toBe('120, 340');
  });

  it('describes web fetch, docs, automation, mcp and generic fallbacks', () => {
    const web = buildToolPresentation(
      {
        toolName: 'builtin_2',
        meta: { url: 'https://example.com/a', statusCode: 200, chars: 42 },
      },
      t,
    );
    expect(web.summary).toBe('chat.toolSummary.web.fetch');
    expect(web.target).toBe('https://example.com/a');
    expect(web.details).toContain('chat.toolMetric.httpStatus');
    expect(web.details).toContain('chat.toolMetric.chars');

    const doc = buildToolPresentation(
      {
        toolName: 'builtin_6',
        meta: { action: 'patch', title: 'Design', version: 3 },
      },
      t,
    );
    expect(doc.summary).toBe('chat.toolSummary.document.patch');
    expect(doc.target).toBe('Design');
    expect(doc.details).toContain('chat.toolMetric.version');

    const mcp = buildToolPresentation(
      {
        toolName: 'mcp_7_0',
        displayNameEn: 'Search Docs',
        meta: { server: 'Search Server' },
      },
      t,
    );
    expect(mcp.visual).toBe('mcp');
    expect(mcp.summary).toBe('chat.toolSummary.mcp.call');
    expect(mcp.target).toBe('Search Server / Search Docs');

    const generic = buildToolPresentation(
      {
        toolName: 'custom_tool',
        args: JSON.stringify({ query: 'hello' }),
      },
      t,
    );
    expect(generic.summary).toBe('chat.toolSummary.generic.run');
    expect(generic.target).toBe('hello');
  });

  it('maps tool families to distinct visual keys', () => {
    expect(resolveToolVisualKey({ toolName: 'builtin_5' })).toBe('browser');
    expect(resolveToolVisualKey({ toolName: 'builtin_2' })).toBe('webFetch');
    expect(resolveToolVisualKey({ toolName: 'builtin_4' })).toBe('webRead');
    expect(resolveToolVisualKey({ toolName: 'builtin_3' })).toBe('todo');
    expect(resolveToolVisualKey({ toolName: 'builtin_6' })).toBe('document');
    expect(resolveToolVisualKey({ toolName: 'builtin_27' })).toBe('automation');
    expect(resolveToolVisualKey({ toolName: 'local_shell' })).toBe('shell');
    expect(resolveToolVisualKey({ toolName: 'local_computer' })).toBe(
      'desktop',
    );
    expect(resolveToolVisualKey({ toolName: 'local_video_edit' })).toBe(
      'media',
    );
    expect(resolveToolVisualKey({ toolName: 'mcp_7_0' })).toBe('mcp');
    expect(toolVisualKeyFromContent({ channel: 'CHROME' }, 'job')).toBe(
      'browser',
    );
    expect(toolVisualKeyFromContent({}, 'job')).toBe('job');
  });
});
