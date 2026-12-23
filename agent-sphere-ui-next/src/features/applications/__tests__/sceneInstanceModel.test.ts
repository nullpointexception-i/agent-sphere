import {
  analyzeSceneInstanceForm,
  buildSceneInstanceTemplatePayload,
  capabilitySpecEnabled,
  capabilitySpecId,
  capabilitySpecKey,
  capabilitySpecName,
  capabilitySpecsFromItems,
  capabilitySpecType,
  countCapabilitySpecs,
  countSamplingParams,
  createCapabilitySpecItem,
  instanceConfigFromObject,
  isCapabilitySpecItemValid,
  isSceneInstanceDirty,
  normalizeBooleanSelectValue,
  normalizeRepairStatus,
  normalizeThinkingSelectValue,
  parseCapabilitySpecs,
  parseInstanceConfig,
  removeCapabilitySpecItem,
  updateCapabilitySpecItem,
  updateSamplingFieldValue,
  validateSamplingConfig,
} from '@/features/applications/sceneInstanceModel';

describe('scene instance capability specs model', () => {
  it('parses an array of objects and preserves unknown fields on round-trip', () => {
    const raw = JSON.stringify([
      {
        type: 'mcp',
        key: 'insight',
        id: 5,
        name: 'Insight MCP',
        displayName: 'Insight',
        enabled: false,
        extra: { nested: true },
      },
    ]);
    const parsed = parseCapabilitySpecs(raw);
    expect(parsed.status).toBe('array');
    expect(parsed.items).toHaveLength(1);
    const item = parsed.items[0];
    expect(capabilitySpecType(item)).toBe('mcp');
    expect(capabilitySpecKey(item)).toBe('insight');
    expect(capabilitySpecId(item)).toBe(5);
    expect(capabilitySpecName(item)).toBe('Insight MCP');
    expect(capabilitySpecEnabled(item)).toBe(false);

    const updated = updateCapabilitySpecItem(item, 'key', 'insight-v2');
    const renamed = updateCapabilitySpecItem(updated, 'name', 'Renamed MCP');
    const updatedAgain = updateCapabilitySpecItem(renamed, 'id', 9);
    const enabledAgain = updateCapabilitySpecItem(
      updatedAgain,
      'enabled',
      true,
    );
    const serialized = capabilitySpecsFromItems([enabledAgain]);
    const restored = JSON.parse(serialized);
    expect(restored).toEqual([
      {
        type: 'mcp',
        key: 'insight-v2',
        id: 9,
        name: 'Renamed MCP',
        displayName: 'Insight',
        enabled: true,
        extra: { nested: true },
      },
    ]);
  });

  it('handles empty, invalid and legacy shapes without breaking', () => {
    expect(parseCapabilitySpecs('').status).toBe('empty');
    expect(parseCapabilitySpecs('   ').status).toBe('empty');

    const invalid = parseCapabilitySpecs('{bad');
    expect(invalid.status).toBe('invalid');
    expect(invalid.text).toBe('{bad');

    const legacyObject = parseCapabilitySpecs('{"type":"mcp"}');
    expect(legacyObject.status).toBe('legacy');
    expect(legacyObject.text).toBe('{"type":"mcp"}');

    const legacyArray = parseCapabilitySpecs('[1,"x"]');
    expect(legacyArray.status).toBe('legacy');

    const emptyArray = parseCapabilitySpecs('[]');
    expect(emptyArray.status).toBe('array');
    expect(emptyArray.items).toEqual([]);
  });

  it('creates, updates and removes structured capability items', () => {
    const first = createCapabilitySpecItem('spec-0');
    expect(first.raw).toEqual({ type: 'mcp', key: '' });
    const second = createCapabilitySpecItem('spec-1');

    const withKey = updateCapabilitySpecItem(first, 'key', 'docs');
    expect(capabilitySpecKey(withKey)).toBe('docs');

    const withoutKey = updateCapabilitySpecItem(withKey, 'key', ' ');
    expect(withoutKey.raw).not.toHaveProperty('key');

    const numericString = {
      ...first,
      raw: { id: '42' },
    };
    expect(capabilitySpecId(numericString)).toBe(42);
    expect(capabilitySpecEnabled({ ...first, raw: { enabled: 'false' } })).toBe(
      false,
    );
    expect(capabilitySpecEnabled({ ...first, raw: {} })).toBe(true);

    const remaining = removeCapabilitySpecItem([first, second], 'spec-0');
    expect(remaining).toEqual([second]);
  });

  it('validates required fields such as type and key or id', () => {
    expect(
      isCapabilitySpecItemValid({
        uid: 'spec-0',
        raw: { type: 'mcp', key: 'insight' },
      }),
    ).toBe(true);
    expect(
      isCapabilitySpecItemValid({
        uid: 'spec-1',
        raw: { type: 'mcp', id: 5 },
      }),
    ).toBe(true);
    expect(
      isCapabilitySpecItemValid({
        uid: 'spec-2',
        raw: { type: 'mcp', key: ' ' },
      }),
    ).toBe(false);
    expect(
      isCapabilitySpecItemValid({ uid: 'spec-3', raw: { key: 'insight' } }),
    ).toBe(false);
  });

  it('counts capability specs only for structured arrays', () => {
    expect(countCapabilitySpecs(parseCapabilitySpecs('[{"type":"mcp"}]'))).toBe(
      1,
    );
    expect(countCapabilitySpecs(parseCapabilitySpecs('{}'))).toBe(0);
    expect(countCapabilitySpecs(parseCapabilitySpecs('{bad'))).toBe(0);
  });
});

describe('scene instance sampling config model', () => {
  it('parses objects, invalid JSON and legacy non-object JSON', () => {
    expect(parseInstanceConfig('').status).toBe('empty');
    const object = parseInstanceConfig('{"temperature":0.7,"extra":1}');
    expect(object.status).toBe('object');
    if (object.status === 'object') {
      expect(object.value).toEqual({ temperature: 0.7, extra: 1 });
    }
    expect(parseInstanceConfig('{bad').status).toBe('invalid');
    expect(parseInstanceConfig('[1,2]').status).toBe('legacy');
    expect(parseInstanceConfig('"text"').status).toBe('legacy');
    expect(parseInstanceConfig('null').status).toBe('legacy');
  });

  it('updates known fields while preserving unknown keys and removes empty values', () => {
    const value = { temperature: 0.7, custom: { flag: true }, stop: ['x'] };
    const updated = updateSamplingFieldValue(value, 'temperature', 1.1);
    expect(updated).toEqual({
      temperature: 1.1,
      custom: { flag: true },
      stop: ['x'],
    });
    const removed = updateSamplingFieldValue(updated, 'temperature', null);
    expect(removed).toEqual({ custom: { flag: true }, stop: ['x'] });
    expect(removed).not.toBe(updated);
    expect(instanceConfigFromObject(removed)).toContain('"custom"');
  });

  it('normalizes select values for thinking and booleans', () => {
    expect(normalizeThinkingSelectValue({ thinking: true })).toBe('enabled');
    expect(normalizeThinkingSelectValue({ thinking: false })).toBe('disabled');
    expect(normalizeThinkingSelectValue({ thinking: 'ENABLED' })).toBe(
      'enabled',
    );
    expect(normalizeThinkingSelectValue({ thinking: 'unknown' })).toBe('');
    expect(normalizeThinkingSelectValue({})).toBe('');
    expect(
      normalizeBooleanSelectValue(
        { parallel_tool_calls: true },
        'parallel_tool_calls',
      ),
    ).toBe('true');
    expect(
      normalizeBooleanSelectValue(
        { parallel_tool_calls: false },
        'parallel_tool_calls',
      ),
    ).toBe('false');
    expect(normalizeBooleanSelectValue({}, 'parallel_tool_calls')).toBe('');
  });

  it('validates sampling field types and bounds', () => {
    expect(
      validateSamplingConfig({
        temperature: 0.7,
        max_tokens: 256,
        top_p: 0.9,
        presence_penalty: -1,
        frequency_penalty: 1.5,
        max_completion_tokens: 128,
        thinking: 'enabled',
        reasoning_effort: 'medium',
        parallel_tool_calls: true,
        seed: 42,
        include_usage: false,
        n: 1,
        logprobs: true,
        top_logprobs: 5,
      }),
    ).toEqual({});

    expect(validateSamplingConfig({ temperature: 2.5 }).temperature).toEqual({
      code: 'max',
      max: 2,
    });
    expect(validateSamplingConfig({ temperature: -0.1 }).temperature).toEqual({
      code: 'min',
      min: 0,
    });
    expect(validateSamplingConfig({ max_tokens: 1.5 }).max_tokens).toEqual({
      code: 'integer',
    });
    expect(validateSamplingConfig({ top_p: '0.5' }).top_p).toEqual({
      code: 'number',
    });
    expect(
      validateSamplingConfig({ thinking: 1 as unknown as string }).thinking,
    ).toEqual({ code: 'thinking' });
    expect(
      validateSamplingConfig({
        parallel_tool_calls: 'yes' as unknown as boolean,
      }).parallel_tool_calls,
    ).toEqual({ code: 'boolean' });
    expect(
      validateSamplingConfig({ reasoning_effort: 5 as unknown as string })
        .reasoning_effort,
    ).toEqual({ code: 'text' });
  });

  it('counts sampling params only for object configs', () => {
    expect(
      countSamplingParams(parseInstanceConfig('{"temperature":0.5,"seed":1}')),
    ).toBe(2);
    expect(countSamplingParams(parseInstanceConfig(''))).toBe(0);
    expect(countSamplingParams(parseInstanceConfig('[1]'))).toBe(0);
  });
});

describe('scene instance form analysis and payload', () => {
  const baseValues = {
    systemPrompt: 'Be helpful',
    capabilitySpecs: '[{"type":"mcp","key":"insight"}]',
    instanceConfig: '{"temperature":0.7,"extra":"keep"}',
    templateInstanceId: 12,
  };

  it('accepts valid form values and builds a trimmed payload', () => {
    const analysis = analyzeSceneInstanceForm(baseValues);
    expect(analysis.valid).toBe(true);
    expect(buildSceneInstanceTemplatePayload(baseValues)).toEqual({
      systemPrompt: 'Be helpful',
      capabilitySpecs: '[{"type":"mcp","key":"insight"}]',
      instanceConfig: '{"temperature":0.7,"extra":"keep"}',
      templateInstanceId: 12,
    });

    const empty = buildSceneInstanceTemplatePayload({
      systemPrompt: '   ',
      capabilitySpecs: ' ',
      instanceConfig: '',
      templateInstanceId: null,
    });
    expect(empty).toEqual({
      systemPrompt: undefined,
      capabilitySpecs: undefined,
      instanceConfig: undefined,
      templateInstanceId: null,
    });
  });

  it('flags invalid JSON, invalid sampling fields and length limits', () => {
    const invalid = analyzeSceneInstanceForm({
      ...baseValues,
      capabilitySpecs: '{bad',
      instanceConfig: '{"temperature":5}',
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.capabilityInvalid).toBe(true);
    expect(invalid.errors.configFieldsInvalid).toBe(true);
    expect(invalid.samplingIssues.temperature).toEqual({
      code: 'max',
      max: 2,
    });

    const invalidItems = analyzeSceneInstanceForm({
      ...baseValues,
      capabilitySpecs: '[{"type":"mcp","key":" "}]',
    });
    expect(invalidItems.errors.capabilityItemsInvalid).toBe(true);
    expect(invalidItems.valid).toBe(false);

    const invalidConfig = analyzeSceneInstanceForm({
      ...baseValues,
      instanceConfig: '{bad',
    });
    expect(invalidConfig.errors.configInvalid).toBe(true);
    expect(invalidConfig.valid).toBe(false);

    const tooLong = analyzeSceneInstanceForm({
      systemPrompt: 'a'.repeat(20001),
      capabilitySpecs: 'b'.repeat(8001),
      instanceConfig: 'c'.repeat(8001),
      templateInstanceId: null,
    });
    expect(tooLong.errors.promptTooLong).toBe(true);
    expect(tooLong.errors.capabilityTooLong).toBe(true);
    expect(tooLong.errors.configTooLong).toBe(true);
    expect(tooLong.valid).toBe(false);
  });

  it('normalizes repair statuses', () => {
    expect(normalizeRepairStatus('REPAIRED')).toBe('REPAIRED');
    expect(normalizeRepairStatus(' skipped ')).toBe('SKIPPED');
    expect(normalizeRepairStatus('FAILED')).toBe('FAILED');
    expect(normalizeRepairStatus(undefined)).toBe('REPAIRED');
  });

  it('detects dirty forms including template instance changes', () => {
    expect(isSceneInstanceDirty(baseValues, baseValues)).toBe(false);
    expect(
      isSceneInstanceDirty(
        { ...baseValues, systemPrompt: 'Changed' },
        baseValues,
      ),
    ).toBe(true);
    expect(
      isSceneInstanceDirty(
        { ...baseValues, templateInstanceId: null },
        baseValues,
      ),
    ).toBe(true);
    expect(
      isSceneInstanceDirty(
        { ...baseValues, templateInstanceId: null },
        { ...baseValues, templateInstanceId: null },
      ),
    ).toBe(false);
  });
});
