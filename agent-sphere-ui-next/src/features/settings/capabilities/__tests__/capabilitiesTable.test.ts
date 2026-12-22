import { CAPABILITY_TABLE_COLUMN_WIDTHS } from '../capabilities.constants';

describe('capability table layout constants', () => {
  it('allocates a visible width for every column', () => {
    const widths = Object.values(CAPABILITY_TABLE_COLUMN_WIDTHS);
    expect(widths.every((width) => width > 0)).toBe(true);
  });
});
