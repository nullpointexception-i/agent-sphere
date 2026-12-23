import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(
  join(process.cwd(), 'src/features/documents/documents.css'),
  'utf8',
);

function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match?.[1] ?? '';
}

describe('documents layout styles', () => {
  it('locks the page surface so the header stays fixed while panes scroll', () => {
    const pageRule = ruleBody('.page-surface.documents-page');
    expect(pageRule).toMatch(/height:\s*100%/);
    expect(pageRule).toMatch(/min-height:\s*0/);
    expect(pageRule).toMatch(/overflow:\s*hidden/);
    expect(pageRule).toMatch(/display:\s*flex/);
    expect(pageRule).toMatch(/flex-direction:\s*column/);

    const headingRule = ruleBody('.documents-page > .page-heading');
    expect(headingRule).toMatch(/flex:\s*none/);

    const workspaceRule = ruleBody('.documents-workspace');
    expect(workspaceRule).toMatch(/flex:\s*1/);
    expect(workspaceRule).toMatch(/min-height:\s*0/);

    const treeRule = ruleBody('.doc-folder-tree');
    expect(treeRule).toMatch(/min-height:\s*0/);
    expect(treeRule).toMatch(/overflow-y:\s*auto/);

    const mainRule = ruleBody('.documents-main');
    expect(mainRule).toMatch(/min-height:\s*0/);
    expect(mainRule).toMatch(/overflow-y:\s*auto/);
  });
});
