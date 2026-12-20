import enUS from '../en-US';
import zhCN from '../zh-CN';

describe('locale resources', () => {
  it('keeps zh-CN and en-US keys in sync', () => {
    const zhKeys = Object.keys(zhCN).sort();
    const enKeys = Object.keys(enUS).sort();
    expect(enKeys).toEqual(zhKeys);
  });

  it('has no empty translation values', () => {
    for (const [, value] of Object.entries(zhCN)) {
      expect(String(value).trim().length).toBeGreaterThan(0);
    }
    for (const [, value] of Object.entries(enUS)) {
      expect(String(value).trim().length).toBeGreaterThan(0);
    }
  });
});
