import {
  assistantRunImageGallery,
  dedupeTimelineImages,
  extractMarkdownImageSources,
  replyReferencesImage,
  resolveFileKeyFromUrl,
} from '../timelineImageModel';

describe('timelineImageModel', () => {
  it('resolves internal file URLs to file keys', () => {
    expect(resolveFileKeyFromUrl('/api/v1/files/abc-123')).toBe('abc-123');
    expect(resolveFileKeyFromUrl('/api/v1/files/abc-123?x=1')).toBe('abc-123');
    expect(
      resolveFileKeyFromUrl('https://as.example.com/api/v1/files/k%201'),
    ).toBe('k 1');
    expect(resolveFileKeyFromUrl('https://cdn.example.com/pic.png')).toBeNull();
    expect(resolveFileKeyFromUrl('/other/path')).toBeNull();
    expect(resolveFileKeyFromUrl('')).toBeNull();
  });

  it('deduplicates images by file key or URL', () => {
    expect(
      dedupeTimelineImages([
        { fileKey: 'k1', contentType: 'image/png' },
        { fileKey: 'k1', contentType: 'image/png' },
        { url: 'https://example.com/a.png' },
        { url: 'https://example.com/a.png' },
        { fileKey: 'k2' },
      ]),
    ).toEqual([
      { fileKey: 'k1', contentType: 'image/png' },
      { url: 'https://example.com/a.png' },
      { fileKey: 'k2' },
    ]);
  });

  it('collects run images on the final assistant row of the run', () => {
    const gallery = assistantRunImageGallery([
      { seq: 1, runId: 10, kind: 'user', content: { text: 'go' } },
      {
        seq: 2,
        runId: 10,
        kind: 'tool',
        content: { images: [{ fileKey: 'a', contentType: 'image/png' }] },
      },
      { seq: 3, runId: 10, kind: 'assistant', content: { reply: 'working' } },
      {
        seq: 4,
        runId: 10,
        kind: 'tool',
        content: { images: [{ fileKey: 'b', contentType: 'image/jpeg' }] },
      },
      { seq: 5, runId: 10, kind: 'assistant', content: { reply: 'done' } },
      {
        seq: 6,
        runId: 11,
        kind: 'background_job',
        content: { images: [{ url: 'https://example.com/c.png' }] },
      },
      { seq: 7, runId: 11, kind: 'assistant', content: { reply: 'job done' } },
    ]);

    expect(gallery.get(5)).toEqual([
      { fileKey: 'a', contentType: 'image/png' },
      { fileKey: 'b', contentType: 'image/jpeg' },
    ]);
    expect(gallery.get(7)).toEqual([{ url: 'https://example.com/c.png' }]);
    expect(gallery.get(3)).toBeUndefined();
  });

  it('detects when a reply already embeds an image via markdown', () => {
    expect(
      extractMarkdownImageSources(
        '![chart](/api/v1/files/k1) and ![alt](https://example.com/x.png "title")',
      ),
    ).toEqual(['/api/v1/files/k1', 'https://example.com/x.png']);
    expect(
      replyReferencesImage('![chart](/api/v1/files/k1)', { fileKey: 'k1' }),
    ).toBe(true);
    expect(replyReferencesImage('No images here', { fileKey: 'k1' })).toBe(
      false,
    );
    expect(
      replyReferencesImage('![x](https://example.com/a.png)', {
        url: 'https://example.com/a.png',
      }),
    ).toBe(true);
  });
});
