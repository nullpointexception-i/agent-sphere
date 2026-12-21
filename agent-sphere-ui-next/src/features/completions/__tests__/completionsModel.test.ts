import {
  formatRouteOption,
  isValidJsonText,
  parseCallUsage,
  prettyJson,
  promptVersionLabel,
  resolveActivePromptVersion,
  resolveEnterpriseDisplayName,
} from '../completionsModel';

describe('completions model', () => {
  it('parses usage payloads and falls back on invalid JSON', () => {
    expect(
      parseCallUsage(
        JSON.stringify({
          prompt_tokens: 100,
          completion_tokens: 20,
          total_tokens: 120,
          prompt_tokens_details: { cached_tokens: 40 },
        }),
      ),
    ).toEqual({
      promptTokens: 100,
      completionTokens: 20,
      totalTokens: 120,
      cacheHitTokens: 40,
      cacheMissTokens: 60,
    });
    expect(parseCallUsage('not-json')).toBeNull();
    expect(parseCallUsage('')).toBeNull();
  });

  it('validates and pretty prints JSON text', () => {
    expect(isValidJsonText('')).toBe(true);
    expect(isValidJsonText('{"a":1}')).toBe(true);
    expect(isValidJsonText('{bad')).toBe(false);
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('raw')).toBe('raw');
  });

  it('resolves the active prompt version from detail fields or prompt list', () => {
    expect(
      resolveActivePromptVersion({
        id: 1,
        activePromptId: 9,
        activePromptVersion: 3,
      }),
    ).toBe(3);
    expect(
      resolveActivePromptVersion({ id: 1, activePromptId: 9 }, [
        { id: 9, version: 2 },
      ]),
    ).toBe(2);
    expect(resolveActivePromptVersion({ id: 1, activePromptId: 9 })).toBeNull();
  });

  it('formats prompt versions and route labels', () => {
    expect(promptVersionLabel(2)).toBe('v2');
    expect(promptVersionLabel(null)).toBe('-');
    expect(
      formatRouteOption({
        id: 1,
        modelName: 'deepseek-flash',
        providerName: 'DeepSeek',
      }),
    ).toBe('deepseek-flash (DeepSeek)');
    expect(formatRouteOption({ id: 1, modelName: 'deepseek-flash' })).toBe(
      'deepseek-flash',
    );
  });

  it('resolves the enterprise display name from organization path names', () => {
    expect(
      resolveEnterpriseDisplayName({
        pathNames: ['Platform', 'Acme', 'Org'],
        tenantName: 'Org',
      }),
    ).toBe('Acme');
    expect(resolveEnterpriseDisplayName({ tenantName: 'Acme' })).toBe('Acme');
    expect(resolveEnterpriseDisplayName({})).toBe('-');
  });
});
