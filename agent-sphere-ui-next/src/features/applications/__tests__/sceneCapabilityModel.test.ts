import {
  capabilityOptionValueForId,
  capabilityOptionValueForKey,
  capabilityRecordLabel,
  capabilitySelectionValue,
  changeCapabilitySpecType,
  isSelectableCapabilityRecord,
  parseApplicationMcpKeys,
  parseCapabilityOptionValue,
  selectCapabilitySpecItem,
} from '../sceneCapabilityModel';
import {
  CAPABILITY_SPEC_FIELD,
  parseCapabilitySpecs,
} from '../sceneInstanceModel';

function specItem(raw: Record<string, unknown>) {
  const parsed = parseCapabilitySpecs(JSON.stringify([raw]));
  return parsed.items[0];
}

describe('sceneCapabilityModel', () => {
  it('parses configured application MCP keys safely', () => {
    expect(
      parseApplicationMcpKeys(
        JSON.stringify({
          mcp: {
            insight: { serverUrl: 'https://insight.example.com/mcp' },
            ' insight-2 ': { serverUrl: 'https://insight-2.example.com/mcp' },
            '': { serverUrl: 'https://ignored.example.com' },
          },
        }),
      ),
    ).toEqual(['insight', 'insight-2']);
    expect(parseApplicationMcpKeys('')).toEqual([]);
    expect(parseApplicationMcpKeys('{bad')).toEqual([]);
    expect(parseApplicationMcpKeys(JSON.stringify({ mcp: [] }))).toEqual([]);
    expect(parseApplicationMcpKeys(JSON.stringify({ apiBase: '/x' }))).toEqual(
      [],
    );
  });

  it('encodes and parses option values', () => {
    expect(capabilityOptionValueForId(5)).toBe('id:5');
    expect(capabilityOptionValueForKey('insight')).toBe('key:insight');
    expect(parseCapabilityOptionValue('id:5')).toEqual({ id: 5 });
    expect(parseCapabilityOptionValue('key:insight')).toEqual({
      key: 'insight',
    });
    expect(parseCapabilityOptionValue('id:0')).toBeNull();
    expect(parseCapabilityOptionValue('id:abc')).toBeNull();
    expect(parseCapabilityOptionValue('key:')).toBeNull();
    expect(parseCapabilityOptionValue('')).toBeNull();
    expect(parseCapabilityOptionValue(null)).toBeNull();
  });

  it('replaces key with ID and ID with key when selecting a capability', () => {
    const item = specItem({
      type: 'mcp',
      key: 'insight',
      enabled: true,
      extra: { keep: true },
    });
    expect(capabilitySelectionValue(item)).toBe('key:insight');

    const byId = selectCapabilitySpecItem(item, { id: 5 });
    expect(byId.raw).toEqual({
      type: 'mcp',
      id: 5,
      enabled: true,
      extra: { keep: true },
    });
    expect(byId.raw).not.toHaveProperty(CAPABILITY_SPEC_FIELD.KEY);
    expect(capabilitySelectionValue(byId)).toBe('id:5');

    const byKey = selectCapabilitySpecItem(byId, { key: 'insight-2' });
    expect(byKey.raw).toEqual({
      type: 'mcp',
      key: 'insight-2',
      enabled: true,
      extra: { keep: true },
    });
    expect(byKey.raw).not.toHaveProperty(CAPABILITY_SPEC_FIELD.ID);

    const cleared = selectCapabilitySpecItem(byKey, null);
    expect(cleared.raw).not.toHaveProperty(CAPABILITY_SPEC_FIELD.KEY);
    expect(cleared.raw).not.toHaveProperty(CAPABILITY_SPEC_FIELD.ID);
    expect(capabilitySelectionValue(cleared)).toBe('');
  });

  it('clears the capability reference when the type changes', () => {
    const item = specItem({
      type: 'mcp',
      id: 5,
      key: 'insight',
      name: 'Insight',
      enabled: false,
    });
    const changed = changeCapabilitySpecType(item, 'skill');
    expect(changed.raw).toEqual({
      type: 'skill',
      name: 'Insight',
      enabled: false,
    });
  });

  it('localizes builtin labels and filters auto-included builtins', () => {
    const builtin = {
      id: 12,
      name: 'browser',
      displayNameCn: '浏览器操作',
      displayNameEn: 'Browser',
    };
    expect(capabilityRecordLabel('builtin', builtin, 'en-US')).toBe('Browser');
    expect(capabilityRecordLabel('builtin', builtin, 'zh-CN')).toBe(
      '浏览器操作',
    );
    expect(
      capabilityRecordLabel('skill', { id: 9, name: 'Skill A' }, 'en-US'),
    ).toBe('Skill A');
    expect(
      capabilityRecordLabel(
        'mcp',
        { id: 5, capabilityKey: 'insight' },
        'en-US',
      ),
    ).toBe('insight');
    expect(capabilityRecordLabel('cli', { id: 3 }, 'en-US')).toBe('#3');

    expect(isSelectableCapabilityRecord('builtin', builtin)).toBe(true);
    expect(
      isSelectableCapabilityRecord('builtin', {
        ...builtin,
        needConfig: false,
      }),
    ).toBe(false);
    expect(isSelectableCapabilityRecord('mcp', { id: 0 })).toBe(false);
    expect(isSelectableCapabilityRecord('mcp', null)).toBe(false);
  });
});
