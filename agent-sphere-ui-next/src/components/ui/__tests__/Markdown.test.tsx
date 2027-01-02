import { render } from '@testing-library/react';
import { Markdown } from '@/components/ui/Markdown';

describe('Markdown', () => {
  it('renders common GFM blocks and inline formatting', () => {
    const { container } = render(
      <Markdown
        text={[
          '**Valuation**',
          '',
          '- Price **337.76**',
          '- PE 37.6',
          '',
          '| Metric | Value |',
          '| --- | --- |',
          '| EPS | 8.98 |',
          '',
          '```ts',
          'const value = 1;',
          '```',
        ].join('\n')}
      />,
    );

    expect(container.querySelector('strong')?.textContent).toBe('Valuation');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelector('ul li strong')?.textContent).toBe('337.76');
    expect(container.querySelectorAll('table tbody tr')).toHaveLength(1);
    expect(container.querySelector('pre code')?.textContent).toContain(
      'const value = 1;',
    );
  });

  it('renders inline markdown inside list items', () => {
    const { container } = render(
      <Markdown text={'- First **important** item\n- Second *item*'} />,
    );

    const items = container.querySelectorAll('ul li');
    expect(items).toHaveLength(2);
    expect(items[0].querySelector('strong')?.textContent).toBe('important');
    expect(items[1].querySelector('em')?.textContent).toBe('item');
    expect(container.textContent).not.toContain('**');
  });

  it('escapes raw html and drops unsafe link protocols', () => {
    const { container } = render(
      <Markdown
        text={'<script>alert(1)</script>\n\n[bad](javascript:alert(1))'}
      />,
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('<script>alert(1)</script>');
    expect(container.querySelector('a')).toBeNull();
  });

  it('normalizes malformed headings and tables from model output', () => {
    const { container } = render(
      <Markdown
        text={[
          '##一、上古传说时期| 时期 | 时间（约） | 说明 |',
          '|---|---|---|',
          '|三皇五帝|约前3000—前2070年|传说时代|',
          '',
          '##二、周—秦',
          '朝代 | 起止时间 | 备注',
          '--|--|--',
          '西周 | 前1046—前771年 | 武王伐纣',
        ].join('\n')}
      />,
    );

    const headings = container.querySelectorAll('h2.ui-md-heading');
    expect(headings).toHaveLength(2);
    expect(headings[0].textContent).toBe('一、上古传说时期');
    expect(headings[1].textContent).toBe('二、周—秦');

    const tables = container.querySelectorAll('table.ui-md-table');
    expect(tables).toHaveLength(2);
    expect(tables[0].querySelectorAll('thead th')).toHaveLength(3);
    expect(tables[0].querySelectorAll('tbody tr')).toHaveLength(1);
    expect(tables[0].textContent).toContain('三皇五帝');
    expect(tables[1].textContent).toContain('西周');
    expect(container.textContent).not.toContain('|---|');
    expect(container.textContent).not.toContain('##一');
  });

  it('unwraps a whole reply accidentally placed in a markdown fenced block', () => {
    const { container } = render(
      <Markdown
        text={[
          '```markdown',
          '# Title',
          '',
          '| A | B |',
          '|---|---|',
          '| 1 | 2 |',
          '```',
        ].join('\n')}
      />,
    );

    expect(container.querySelector('h1.ui-md-heading')?.textContent).toBe(
      'Title',
    );
    expect(container.querySelectorAll('table tbody tr')).toHaveLength(1);
    expect(container.querySelector('pre')).toBeNull();
  });

  it('supports custom inline text and image rendering without touching code blocks', () => {
    const { container } = render(
      <Markdown
        text={
          'See documentId: 256\n\n![demo](/api/v1/files/k1)\n\n```\ndocumentId: 999\n```'
        }
        renderInlineText={(text) => `[ref:${text}]`}
        renderImage={({ src, alt }) => (
          <span data-custom-image={src}>{alt}</span>
        )}
      />,
    );

    expect(container.textContent).toContain('[ref:See documentId: 256]');
    expect(
      container.querySelector('[data-custom-image="/api/v1/files/k1"]'),
    ).toBeTruthy();
    expect(container.querySelector('pre code')?.textContent).toContain(
      'documentId: 999',
    );
    expect(container.textContent).not.toContain('[ref:documentId: 999]');
  });
});
