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
