import { groupOptionsByProvider } from '../optionGroups';

describe('groupOptionsByProvider', () => {
  it('groups options by provider while preserving first-seen order', () => {
    const groups = groupOptionsByProvider(
      [
        { value: 1, label: 'Model A', providerName: 'Provider A' },
        { value: 2, label: 'Model B', providerName: 'Provider B' },
        { value: 3, label: 'Model C', providerName: 'Provider A' },
      ],
      'Unknown provider',
    );

    expect(groups).toEqual([
      {
        label: 'Provider A',
        options: [
          { value: 1, label: 'Model A', providerName: 'Provider A' },
          { value: 3, label: 'Model C', providerName: 'Provider A' },
        ],
      },
      {
        label: 'Provider B',
        options: [{ value: 2, label: 'Model B', providerName: 'Provider B' }],
      },
    ]);
  });

  it('uses the fallback label for options without a provider', () => {
    const options: Array<{
      value: number;
      label: string;
      providerName?: string;
    }> = [{ value: 1, label: 'Model A' }];
    const groups = groupOptionsByProvider(options, 'Unknown provider');
    expect(groups).toEqual([
      {
        label: 'Unknown provider',
        options: [{ value: 1, label: 'Model A' }],
      },
    ]);
  });
});
