import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useQueries } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Input, Select } from 'antd';
import { useMemo, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationQueryKeys } from '../queryKeys';
import {
  capabilityOptionValueForId,
  capabilityOptionValueForKey,
  capabilityRecordLabel,
  capabilitySelectionValue,
  changeCapabilitySpecType,
  fetchSceneCapabilityRecords,
  isSelectableCapabilityRecord,
  parseApplicationMcpKeys,
  parseCapabilityOptionValue,
  SCENE_CAPABILITY_QUERY_TYPES,
  type SceneCapabilityOption,
  selectCapabilitySpecItem,
} from '../sceneCapabilityModel';
import {
  CAPABILITY_SPEC_EXAMPLE,
  CAPABILITY_SPEC_FIELD,
  CAPABILITY_SPEC_TYPE,
  CAPABILITY_SPEC_TYPE_OPTIONS,
  type CapabilitySpecEditableField,
  type CapabilitySpecItem,
  type CapabilitySpecsParse,
  capabilitySpecEnabled,
  capabilitySpecId,
  capabilitySpecKey,
  capabilitySpecName,
  capabilitySpecsFromItems,
  capabilitySpecType,
  capabilityTypeLabelKey,
  createCapabilitySpecItem,
  DEFAULT_CAPABILITY_SPEC_TYPE,
  isCapabilitySpecItemValid,
  nextCapabilitySpecUid,
  removeCapabilitySpecItem,
  SCENE_INSTANCE_LIMITS,
  SCENE_INSTANCE_TEXTAREA_ROWS,
  updateCapabilitySpecItem,
} from '../sceneInstanceModel';

interface SceneInstanceCapabilitySectionProps {
  readOnly: boolean;
  appConfig?: string | null;
  parsed: CapabilitySpecsParse;
  onTextChange: (text: string) => void;
}

const ENABLED_VALUE = 'enabled';
const DISABLED_VALUE = 'disabled';

export function SceneInstanceCapabilitySection({
  readOnly,
  appConfig,
  parsed,
  onTextChange,
}: SceneInstanceCapabilitySectionProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const items = parsed.items;
  const selectedTypes = useMemo(
    () =>
      new Set(
        items
          .map((item) => capabilitySpecType(item).trim().toLowerCase())
          .filter(Boolean),
      ),
    [items],
  );
  const optionQueries = useQueries({
    queries: SCENE_CAPABILITY_QUERY_TYPES.map((type) => ({
      queryKey: applicationQueryKeys.sceneCapabilityOptions(tenantId, type),
      queryFn: () => fetchSceneCapabilityRecords(type),
      enabled: !readOnly && selectedTypes.has(type),
      retry: false,
    })),
  });
  const appMcpKeys = useMemo(
    () => parseApplicationMcpKeys(appConfig),
    [appConfig],
  );
  const optionQueryByType = new Map<string, (typeof optionQueries)[number]>();
  SCENE_CAPABILITY_QUERY_TYPES.forEach((type, index) => {
    optionQueryByType.set(type, optionQueries[index]);
  });
  const optionsByType = new Map<string, SceneCapabilityOption[]>();

  const baseOptionsForType = (type: string): SceneCapabilityOption[] => {
    const cached = optionsByType.get(type);
    if (cached) return cached;
    const options: SceneCapabilityOption[] = [];
    if (type === CAPABILITY_SPEC_TYPE.MCP) {
      for (const key of appMcpKeys) {
        options.push({
          value: capabilityOptionValueForKey(key),
          label: intl.formatMessage(
            { id: 'apps.sceneInstance.capabilityOptionAppMcp' },
            { key },
          ),
        });
      }
    }
    const query = optionQueryByType.get(type);
    const records = Array.isArray(query?.data) ? query.data : [];
    for (const record of records) {
      if (!isSelectableCapabilityRecord(type, record)) continue;
      const value = capabilityOptionValueForId(Number(record.id));
      if (options.some((option) => option.value === value)) continue;
      options.push({
        value,
        label: capabilityRecordLabel(type, record, intl.locale),
      });
    }
    optionsByType.set(type, options);
    return options;
  };

  const currentOptionLabel = (item: CapabilitySpecItem, type: string) => {
    const id = capabilitySpecId(item);
    const key = capabilitySpecKey(item).trim();
    const query = optionQueryByType.get(type);
    const records = Array.isArray(query?.data) ? query.data : [];
    if (id != null) {
      const record = records.find((entry) => Number(entry?.id) === id);
      return record
        ? capabilityRecordLabel(type, record, intl.locale)
        : `#${id}`;
    }
    return key;
  };

  const capabilityOptionsForItem = (
    item: CapabilitySpecItem,
    type: string,
  ): SceneCapabilityOption[] => {
    const base = baseOptionsForType(type);
    const value = capabilitySelectionValue(item);
    if (!value || base.some((option) => option.value === value)) {
      return base;
    }
    return [
      {
        value,
        label: intl.formatMessage(
          { id: 'apps.sceneInstance.capabilityOptionCurrent' },
          { value: currentOptionLabel(item, type) },
        ),
      },
      ...base,
    ];
  };

  const updateItems = (nextItems: CapabilitySpecItem[]) => {
    onTextChange(capabilitySpecsFromItems(nextItems));
  };

  const addItem = () => {
    const item = createCapabilitySpecItem(nextCapabilitySpecUid(items));
    updateItems([...items, item]);
  };

  const removeItem = (uid: string) => {
    updateItems(removeCapabilitySpecItem(items, uid));
  };

  const updateItem = (
    item: CapabilitySpecItem,
    field: CapabilitySpecEditableField,
    value: string | number | boolean | null,
  ) => {
    updateItems(
      items.map((entry) =>
        entry.uid === item.uid
          ? updateCapabilitySpecItem(entry, field, value)
          : entry,
      ),
    );
  };

  const replaceItem = (item: CapabilitySpecItem, next: CapabilitySpecItem) => {
    updateItems(items.map((entry) => (entry.uid === item.uid ? next : entry)));
  };

  const selectCapabilityType = (item: CapabilitySpecItem, type: string) => {
    if (type === capabilitySpecType(item)) return;
    replaceItem(item, changeCapabilitySpecType(item, type));
  };

  const selectCapability = (
    item: CapabilitySpecItem,
    value?: string | null,
  ) => {
    replaceItem(
      item,
      selectCapabilitySpecItem(item, parseCapabilityOptionValue(value)),
    );
  };

  const tooLong = parsed.text.length > SCENE_INSTANCE_LIMITS.capabilitySpecs;
  const invalidText = intl.formatMessage({
    id: 'apps.sceneInstance.capabilityInvalidJson',
  });
  const invalidItems =
    parsed.status === 'array' &&
    items.some((item) => !isCapabilitySpecItemValid(item));
  const legacyText = intl.formatMessage({
    id: 'apps.sceneInstance.capabilityLegacy',
  });

  const renderTypeOptions = (current: string) => {
    const values = [...CAPABILITY_SPEC_TYPE_OPTIONS];
    if (current && !values.includes(current as (typeof values)[number])) {
      values.push(current as (typeof values)[number]);
    }
    return values.map((value) => ({
      value,
      label: intl.formatMessage({ id: capabilityTypeLabelKey(value) }),
    }));
  };

  const renderRawBlock = (text: string) => (
    <pre className="scene-agent-code">{text}</pre>
  );

  const renderReadOnly = () => {
    if (parsed.status === 'empty') {
      return (
        <div className="scene-agent-empty-inline">
          {intl.formatMessage({
            id: 'apps.sceneInstance.capabilityEmptyReadOnly',
          })}
        </div>
      );
    }
    if (parsed.status === 'invalid') {
      return (
        <>
          <div className="scene-agent-error-banner" role="alert">
            {invalidText}
          </div>
          {renderRawBlock(parsed.text)}
        </>
      );
    }
    if (parsed.status === 'legacy') {
      return (
        <>
          <div className="scene-agent-info-banner">{legacyText}</div>
          {renderRawBlock(parsed.text)}
        </>
      );
    }
    if (!items.length) {
      return (
        <div className="scene-agent-empty-inline">
          {intl.formatMessage({
            id: 'apps.sceneInstance.capabilityEmptyReadOnly',
          })}
        </div>
      );
    }
    return (
      <div className="scene-agent-card-list">
        {items.map((item) => {
          const type = capabilitySpecType(item);
          const key = capabilitySpecKey(item);
          const id = capabilitySpecId(item);
          const name = capabilitySpecName(item);
          const enabled = capabilitySpecEnabled(item);
          return (
            <div className="scene-agent-read-card" key={item.uid}>
              <div className="scene-agent-read-card-head">
                <TagPill tone="blue">
                  {intl.formatMessage({ id: capabilityTypeLabelKey(type) })}
                </TagPill>
                <strong>
                  {name ||
                    key ||
                    (id != null ? `#${id}` : capabilitySpecKey(item) || '-')}
                </strong>
                <TagPill tone={enabled ? 'green' : 'default'}>
                  {intl.formatMessage({
                    id: enabled
                      ? 'apps.sceneInstance.capabilityEnabled'
                      : 'apps.sceneInstance.capabilityDisabled',
                  })}
                </TagPill>
              </div>
              <div className="scene-agent-read-card-meta">
                {key ? (
                  <span>
                    {intl.formatMessage({
                      id: 'apps.sceneInstance.capabilityKey',
                    })}
                    : <code>{key}</code>
                  </span>
                ) : null}
                {id != null ? (
                  <span>
                    {intl.formatMessage({
                      id: 'apps.sceneInstance.capabilityId',
                    })}
                    : <code>{id}</code>
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section className="scene-agent-section">
      <div className="scene-agent-section-head">
        <div>
          <h3 className="scene-agent-section-title">
            {intl.formatMessage({ id: 'apps.sceneInstance.capabilityTitle' })}
          </h3>
          <p className="scene-agent-section-hint">
            {intl.formatMessage({ id: 'apps.sceneInstance.capabilityHint' })}
          </p>
        </div>
        {!readOnly ? (
          <button
            type="button"
            className="scene-agent-link-btn"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((open) => !open)}
          >
            {intl.formatMessage({
              id: advancedOpen
                ? 'apps.sceneInstance.advancedJsonHide'
                : 'apps.sceneInstance.advancedJsonShow',
            })}
          </button>
        ) : null}
      </div>

      {readOnly ? (
        renderReadOnly()
      ) : (
        <>
          {tooLong ? (
            <div className="scene-agent-error-banner" role="alert">
              {intl.formatMessage(
                { id: 'apps.sceneInstance.capabilityTooLong' },
                { max: SCENE_INSTANCE_LIMITS.capabilitySpecs },
              )}
            </div>
          ) : null}
          {parsed.status === 'invalid' ? (
            <div className="scene-agent-error-banner" role="alert">
              {invalidText}
            </div>
          ) : null}
          {invalidItems ? (
            <div className="scene-agent-error-banner" role="alert">
              {intl.formatMessage({
                id: 'apps.sceneInstance.capabilityFieldsInvalid',
              })}
            </div>
          ) : null}
          {parsed.status === 'legacy' ? (
            <>
              <div className="scene-agent-info-banner">{legacyText}</div>
              {renderRawBlock(parsed.text)}
              <Button
                size="small"
                className="scene-agent-soft-btn"
                onClick={() => onTextChange('[]')}
              >
                {intl.formatMessage({
                  id: 'apps.sceneInstance.capabilityLegacyReplace',
                })}
              </Button>
            </>
          ) : null}
          {parsed.status === 'array' || parsed.status === 'empty' ? (
            <>
              {items.length ? (
                <div className="scene-agent-card-list">
                  {items.map((item, index) => {
                    const type = capabilitySpecType(item);
                    const name = capabilitySpecName(item);
                    const enabled = capabilitySpecEnabled(item);
                    const typeId = `scene-agent-spec-type-${item.uid}`;
                    const capabilityId = `scene-agent-spec-capability-${item.uid}`;
                    const nameId = `scene-agent-spec-name-${item.uid}`;
                    const statusId = `scene-agent-spec-status-${item.uid}`;
                    const itemValid = isCapabilitySpecItemValid(item);
                    const capabilityValue = capabilitySelectionValue(item);
                    const capabilityOptions = capabilityOptionsForItem(
                      item,
                      type,
                    );
                    const capabilityQuery = optionQueryByType.get(type);
                    const capabilityLoading = Boolean(
                      capabilityQuery?.isLoading,
                    );
                    const capabilityError = Boolean(capabilityQuery?.isError);
                    const hasSelectableOptions =
                      baseOptionsForType(type).length > 0;
                    return (
                      <div
                        className={`scene-agent-edit-card${itemValid ? '' : ' is-invalid'}`}
                        key={item.uid}
                      >
                        <div className="scene-agent-edit-card-head">
                          <div className="scene-agent-edit-card-title">
                            <TagPill tone="blue">
                              {intl.formatMessage({
                                id: capabilityTypeLabelKey(type),
                              })}
                            </TagPill>
                            {name ? <span>{name}</span> : null}
                            <span className="scene-agent-edit-card-index">
                              #{index + 1}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="scene-agent-remove-btn"
                            aria-label={intl.formatMessage({
                              id: 'apps.sceneInstance.capabilityRemove',
                            })}
                            title={intl.formatMessage({
                              id: 'apps.sceneInstance.capabilityRemove',
                            })}
                            onClick={() => removeItem(item.uid)}
                          >
                            <DeleteOutlined />
                          </button>
                        </div>
                        <div className="scene-agent-field-grid">
                          <label className="scene-agent-field" htmlFor={typeId}>
                            <span className="scene-agent-field-label">
                              {intl.formatMessage({
                                id: 'apps.sceneInstance.capabilityType',
                              })}
                            </span>
                            <Select
                              id={typeId}
                              className="scene-agent-select"
                              value={type || DEFAULT_CAPABILITY_SPEC_TYPE}
                              options={renderTypeOptions(type)}
                              onChange={(value: string) =>
                                selectCapabilityType(item, value)
                              }
                            />
                          </label>
                          <label
                            className="scene-agent-field scene-agent-capability-field"
                            htmlFor={capabilityId}
                          >
                            <span className="scene-agent-field-label">
                              {intl.formatMessage({
                                id: 'apps.sceneInstance.capabilitySelect',
                              })}
                            </span>
                            <Select
                              id={capabilityId}
                              className="scene-agent-select"
                              value={capabilityValue || undefined}
                              options={capabilityOptions}
                              loading={capabilityLoading}
                              showSearch
                              allowClear
                              optionFilterProp="label"
                              popupMatchSelectWidth={false}
                              placeholder={intl.formatMessage({
                                id: 'apps.sceneInstance.capabilitySelectPlaceholder',
                              })}
                              onChange={(value?: string) =>
                                selectCapability(item, value)
                              }
                            />
                            {capabilityError ? (
                              <span
                                className="scene-agent-field-error"
                                role="alert"
                              >
                                {intl.formatMessage({
                                  id: 'apps.sceneInstance.capabilitySelectLoadFailed',
                                })}
                              </span>
                            ) : null}
                            {!capabilityLoading &&
                            !capabilityError &&
                            !hasSelectableOptions ? (
                              <span className="scene-agent-field-hint">
                                {intl.formatMessage({
                                  id: 'apps.sceneInstance.capabilitySelectEmpty',
                                })}
                              </span>
                            ) : null}
                          </label>
                          <label className="scene-agent-field" htmlFor={nameId}>
                            <span className="scene-agent-field-label">
                              {intl.formatMessage({
                                id: 'apps.sceneInstance.capabilityName',
                              })}
                            </span>
                            <Input
                              id={nameId}
                              className="scene-agent-input"
                              value={name}
                              placeholder={intl.formatMessage({
                                id: 'apps.sceneInstance.capabilityNamePlaceholder',
                              })}
                              onChange={(event) =>
                                updateItem(
                                  item,
                                  CAPABILITY_SPEC_FIELD.NAME,
                                  event.target.value,
                                )
                              }
                            />
                          </label>
                          <label
                            className="scene-agent-field"
                            htmlFor={statusId}
                          >
                            <span className="scene-agent-field-label">
                              {intl.formatMessage({
                                id: 'apps.sceneInstance.capabilityStatus',
                              })}
                            </span>
                            <Select
                              id={statusId}
                              className="scene-agent-select"
                              value={enabled ? ENABLED_VALUE : DISABLED_VALUE}
                              options={[
                                {
                                  value: ENABLED_VALUE,
                                  label: intl.formatMessage({
                                    id: 'apps.sceneInstance.capabilityEnabled',
                                  }),
                                },
                                {
                                  value: DISABLED_VALUE,
                                  label: intl.formatMessage({
                                    id: 'apps.sceneInstance.capabilityDisabled',
                                  }),
                                },
                              ]}
                              onChange={(value: string) =>
                                updateItem(
                                  item,
                                  CAPABILITY_SPEC_FIELD.ENABLED,
                                  value === ENABLED_VALUE,
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="scene-agent-empty-inline">
                  {intl.formatMessage({
                    id: 'apps.sceneInstance.capabilityEmpty',
                  })}
                </div>
              )}
              <Button
                size="small"
                icon={<PlusOutlined />}
                className="scene-agent-soft-btn"
                onClick={addItem}
              >
                {intl.formatMessage({
                  id: 'apps.sceneInstance.capabilityAdd',
                })}
              </Button>
            </>
          ) : null}

          {advancedOpen ? (
            <div className="scene-agent-advanced">
              <label
                className="scene-agent-field"
                htmlFor="scene-agent-capability-json"
              >
                <span className="scene-agent-field-label">
                  {intl.formatMessage({ id: 'apps.sceneInstance.jsonEditor' })}
                </span>
                <Input.TextArea
                  id="scene-agent-capability-json"
                  className="scene-agent-textarea scene-agent-mono"
                  value={parsed.text}
                  placeholder={CAPABILITY_SPEC_EXAMPLE}
                  maxLength={SCENE_INSTANCE_LIMITS.capabilitySpecs}
                  rows={SCENE_INSTANCE_TEXTAREA_ROWS}
                  onChange={(event) => onTextChange(event.target.value)}
                />
              </label>
              {parsed.status === 'invalid' ? (
                <div className="scene-agent-field-error" role="alert">
                  {invalidText}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
