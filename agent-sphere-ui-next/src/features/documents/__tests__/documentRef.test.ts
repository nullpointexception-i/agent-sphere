import { hasDocumentRef, splitDocumentRefs } from '../documentRef';

describe('documentRef', () => {
  it('parses parenthesized and bare document references with optional version', () => {
    const segments = splitDocumentRefs(
      'Created 《Trip》(documentId: 256, v1), see documentId=257 and documentId：258.',
    );

    const refs = segments.filter((segment) => segment.type === 'documentRef');
    expect(refs).toEqual([
      {
        type: 'documentRef',
        documentId: 256,
        version: 1,
        raw: '(documentId: 256, v1)',
      },
      {
        type: 'documentRef',
        documentId: 257,
        raw: 'documentId=257',
      },
      {
        type: 'documentRef',
        documentId: 258,
        raw: 'documentId：258',
      },
    ]);
  });

  it('keeps plain text intact and ignores zero or malformed ids', () => {
    expect(splitDocumentRefs('plain text')).toEqual([
      { type: 'text', text: 'plain text' },
    ]);
    expect(splitDocumentRefs('documentId: 0')).toEqual([
      { type: 'text', text: 'documentId: 0' },
    ]);
    expect(hasDocumentRef('documentId: 12')).toBe(true);
    expect(hasDocumentRef('no refs here')).toBe(false);
  });

  it('preserves surrounding text order', () => {
    const segments = splitDocumentRefs('A (documentId: 5, v2) B');
    expect(segments).toEqual([
      { type: 'text', text: 'A ' },
      {
        type: 'documentRef',
        documentId: 5,
        version: 2,
        raw: '(documentId: 5, v2)',
      },
      { type: 'text', text: ' B' },
    ]);
  });
});
