import {
  dedupeTimelineImages,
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

});
