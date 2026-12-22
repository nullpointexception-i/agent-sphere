import {
  COMPLETIONS_TABLE_COLUMN_WIDTHS,
  COMPLETIONS_TABLE_SCROLL_X,
} from '../constants';

describe('completions table layout constants', () => {
  it('allocates a visible width for every column and matches the scroll width', () => {
    const widths = Object.values(COMPLETIONS_TABLE_COLUMN_WIDTHS);
    expect(widths.every((width) => width > 0)).toBe(true);
    expect(COMPLETIONS_TABLE_SCROLL_X).toBe(
      widths.reduce((total, width) => total + width, 0),
    );
  });
});
