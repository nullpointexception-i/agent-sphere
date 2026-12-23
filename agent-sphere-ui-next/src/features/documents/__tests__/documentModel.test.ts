import {
  ALL_DOCUMENTS_SELECTION,
  canWriteDocument,
  commentQuotePreview,
  documentDownloadName,
  documentKind,
  documentPreviewText,
  formatDocumentSize,
  groupCommentThreads,
  parseDocumentId,
  resolveShareToken,
  selectionQueryFolderId,
  UNFILED_SELECTION,
} from '../documentModel';
import {
  docWriteActionLabelKey,
  extractDocWriteView,
  isDocWriteToolContent,
} from '../docwriteModel';
import {
  buildFolderTree,
  descendantFolderIds,
  extractToc,
  folderMoveOptions,
  folderPath,
} from '../wikiModel';

const folders = [
  { id: 3, parentId: 1, name: 'Child B', sortOrder: 2, documentCount: 1 },
  { id: 1, parentId: null, name: 'Root', sortOrder: 1, documentCount: 2 },
  { id: 2, parentId: null, name: 'Root 2', sortOrder: 1, documentCount: 0 },
  { id: 4, parentId: 1, name: 'Child A', sortOrder: 1, documentCount: 3 },
];

describe('document wiki model', () => {
  it('builds a sorted nested folder tree', () => {
    const tree = buildFolderTree(folders);
    expect(tree.map((node) => node.id)).toEqual([1, 2]);
    expect(tree[0].children.map((node) => node.id)).toEqual([4, 3]);
  });

  it('resolves folder paths and descendants', () => {
    expect(folderPath(folders, 3).map((folder) => folder.name)).toEqual([
      'Root',
      'Child B',
    ]);
    expect(folderPath(folders, 999)).toEqual([]);
    expect(descendantFolderIds(folders, 1).sort()).toEqual([1, 3, 4]);
  });

  it('builds move options excluding the moved subtree', () => {
    const options = folderMoveOptions(folders, 1);
    expect(options.map((option) => option.value)).toEqual([2]);
    const allOptions = folderMoveOptions(folders);
    expect(allOptions.map((option) => option.value)).toEqual([1, 4, 3, 2]);
    expect(allOptions.find((option) => option.value === 4)?.depth).toBe(1);
  });

  it('extracts TOC headings h1-h6 outside fenced code', () => {
    const markdown = [
      '# Title',
      '## `Code` **bold** section',
      '```md',
      '# Not a heading',
      '```',
      '###### Deep',
      '####### Too deep',
      '#NoSpace',
      '### Tail ###',
    ].join('\n');
    const toc = extractToc(markdown);
    expect(toc).toEqual([
      { level: 1, text: 'Title', index: 0 },
      { level: 2, text: 'Code bold section', index: 1 },
      { level: 6, text: 'Deep', index: 2 },
      { level: 3, text: 'Tail', index: 3 },
    ]);
  });

  it('returns empty TOC for missing markdown', () => {
    expect(extractToc('')).toEqual([]);
    expect(extractToc(undefined)).toEqual([]);
  });
});

describe('document model helpers', () => {
  it('detects document kind and download filename', () => {
    expect(
      documentKind({ title: 'note.md', contentType: 'text/markdown' }),
    ).toBe('markdown');
    expect(documentKind({ title: 'plain', contentType: 'text/plain' })).toBe(
      'text',
    );
    expect(documentKind({ title: 'file.pdf' })).toBe('pdf');
    expect(documentKind({ title: 'file.docx' })).toBe('word');
    expect(
      documentDownloadName({
        id: 7,
        title: 'Note',
        contentType: 'text/markdown',
      }),
    ).toBe('Note.md');
    expect(
      documentDownloadName({
        id: 7,
        title: 'Plain',
        contentType: 'text/plain',
      }),
    ).toBe('Plain.txt');
    expect(
      documentDownloadName({
        id: 7,
        title: 'already.txt',
        contentType: 'text/plain',
      }),
    ).toBe('already.txt');
  });

  it('cleans and truncates preview text', () => {
    const preview = documentPreviewText(
      '# Heading\n\n```code```\nSome **bold** text that is longer than limit',
      20,
    );
    expect(preview.endsWith('…')).toBe(true);
    expect(preview.length).toBeLessThanOrEqual(21);
    expect(documentPreviewText(null)).toBe('');
  });

  it('formats sizes and parses document ids', () => {
    expect(formatDocumentSize(0)).toBe('');
    expect(formatDocumentSize(900)).toBe('900');
    expect(formatDocumentSize(1500)).toBe('1.5k');
    expect(parseDocumentId('12')).toBe(12);
    expect(parseDocumentId('0')).toBeNull();
    expect(parseDocumentId('abc')).toBeNull();
    expect(parseDocumentId(null)).toBeNull();
  });

  it('checks ownership and share token fallback', () => {
    expect(canWriteDocument({ createdBy: 'alice' }, 'alice', false)).toBe(true);
    expect(canWriteDocument({ createdBy: 'alice' }, 'bob', false)).toBe(false);
    expect(canWriteDocument({ createdBy: 'alice' }, 'bob', true)).toBe(true);
    expect(canWriteDocument(null, 'alice', true)).toBe(false);
    expect(resolveShareToken({ token: 'abc' })).toBe('abc');
    expect(resolveShareToken({ shareToken: 'legacy' })).toBe('legacy');
    expect(resolveShareToken({})).toBe('');
  });

  it('maps selection to backend folder filter', () => {
    expect(selectionQueryFolderId(ALL_DOCUMENTS_SELECTION)).toBeUndefined();
    expect(selectionQueryFolderId(UNFILED_SELECTION)).toBe(0);
    expect(selectionQueryFolderId({ type: 'folder', folderId: 9 })).toBe(9);
  });

  it('groups top-level comments and one-level replies', () => {
    const comments = [
      {
        id: 1,
        documentId: 5,
        content: 'top',
        status: 'OPEN',
        mine: true,
        canModerate: false,
      },
      {
        id: 2,
        documentId: 5,
        parentId: 1,
        content: 'reply',
        status: 'OPEN',
        mine: false,
        canModerate: false,
      },
      {
        id: 3,
        documentId: 5,
        content: 'other',
        status: 'RESOLVED',
        mine: false,
        canModerate: true,
      },
      {
        id: 4,
        documentId: 5,
        parentId: 99,
        content: 'orphan',
        status: 'OPEN',
        mine: false,
        canModerate: false,
      },
    ] as any;
    const threads = groupCommentThreads(comments);
    expect(threads.map((thread) => thread.comment.id)).toEqual([1, 3, 4]);
    expect(threads[0].replies.map((reply) => reply.id)).toEqual([2]);
    expect(commentQuotePreview('a'.repeat(250)).length).toBe(201);
  });
});

describe('docwrite tool model', () => {
  it('detects docwrite tool content from names or artifact shape', () => {
    expect(isDocWriteToolContent({ toolName: 'builtin_6' })).toBe(true);
    expect(isDocWriteToolContent({ displayNameEn: 'Doc Write' })).toBe(true);
    expect(isDocWriteToolContent({ name: 'docwrite' })).toBe(true);
    expect(
      isDocWriteToolContent({
        artifact: JSON.stringify({ documentId: 11, action: 'patch' }),
      }),
    ).toBe(true);
    expect(isDocWriteToolContent({ toolName: 'builtin_3' })).toBe(false);
  });

  it('extracts a docwrite view from artifact json', () => {
    const view = extractDocWriteView({
      toolName: 'builtin_6',
      artifact: JSON.stringify({
        documentId: 21,
        title: 'Meeting notes',
        preview: 'Summary',
        content: '# Full content',
        action: 'create',
        version: 3,
      }),
    });
    expect(view).not.toBeNull();
    expect(view).toMatchObject({
      documentId: 21,
      title: 'Meeting notes',
      preview: 'Summary',
      content: '# Full content',
      action: 'create',
      version: 3,
      failed: false,
    });
  });

  it('falls back to args and supports nested or artifactId payloads', () => {
    const fromArgs = extractDocWriteView({
      toolName: 'builtin_6',
      args: { action: 'create', title: 'Draft', content: 'Body' },
    });
    expect(fromArgs?.documentId).toBeNull();
    expect(fromArgs?.title).toBe('Draft');
    expect(fromArgs?.preview).toBe('Body');
    expect(fromArgs?.failed).toBe(false);

    const nested = extractDocWriteView({
      toolName: 'builtin_6',
      artifact: {
        data: {
          artifactId: '33',
          title: 'Nested doc',
          documents: [
            {
              documentId: 33,
              title: 'Nested doc',
              preview: 'p',
              createdAt: '2026-01-01',
            },
          ],
        },
      },
    });
    expect(nested?.documentId).toBe(33);
    expect(nested?.documents).toHaveLength(1);
    expect(nested?.createdAt).toBe('2026-01-01');
  });

  it('marks failed results and maps action label keys', () => {
    const failed = extractDocWriteView({
      toolName: 'builtin_6',
      artifact: JSON.stringify({ action: 'error', preview: 'boom' }),
    });
    expect(failed?.failed).toBe(true);
    expect(docWriteActionLabelKey('create')).toBe(
      'chat.documentWrite.action.create',
    );
    expect(docWriteActionLabelKey('something-else')).toBe(
      'chat.documentWrite.action.unknown',
    );
    expect(extractDocWriteView({ toolName: 'builtin_9' })).toBeNull();
  });
});
