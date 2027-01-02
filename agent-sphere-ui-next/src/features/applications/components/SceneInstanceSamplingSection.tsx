import { useIntl } from '@umijs/max';
import { Input, InputNumber, Select } from 'antd';
import { useState } from 'react';
import {
  INSTANCE_CONFIG_EXAMPLE,
  type InstanceConfigParse,
  normalizeBooleanSelectValue,
  normalizeThinkingSelectValue,
  readSamplingFieldDef,
  readSamplingNumber,
  readSamplingText,
  SAMPLING_FIELD_DEFS,
  SAMPLING_SELECT_FALSE,
  SAMPLING_SELECT_INHERIT,
  SAMPLING_SELECT_TRUE,
  SAMPLING_THINKING_VALUE,
  type SamplingFieldDef,
  type SamplingFieldIssue,
  SCENE_INSTANCE_LIMITS,
  SCENE_INSTANCE_TEXTAREA_ROWS,
  samplingIssueMessage,
  updateSamplingFieldValue,
} from '../sceneInstanceModel';

interface SceneInstanceSamplingSectionProps {
  readOnly: boolean;
  parsed: InstanceConfigParse;
  issues: Record<string, SamplingFieldIssue>;
  onTextChange: (text: string) => void;
  onObjectChange: (value: Record<string, unknown>) => void;
}

function formatReadOnlyValue(value: unknown): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'string') return value || '-';
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value, null, 2) ?? '-';
}

export function SceneInstanceSamplingSection({
  readOnly,
  parsed,
  issues,
  onTextChange,
  onObjectChange,
}: SceneInstanceSamplingSectionProps) {
  const intl = useIntl();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const tooLong = parsed.text.length > SCENE_INSTANCE_LIMITS.instanceConfig;
  const invalidText = intl.formatMessage({
    id: 'apps.sceneInstance.configInvalidJson',
  });
  const legacyText = intl.formatMessage({
    id: 'apps.sceneInstance.configLegacy',
  });

  const updateValue = (key: string, next: unknown) => {
    if (parsed.status !== 'object' && parsed.status !== 'empty') return;
    onObjectChange(updateSamplingFieldValue(parsed.value, key, next));
  };

  const renderIssue = (issue?: SamplingFieldIssue) => {
    if (!issue) return null;
    const message = samplingIssueMessage(issue);
    return (
      <span className="scene-agent-field-error" role="alert">
        {intl.formatMessage({ id: message.id }, message.values)}
      </span>
    );
  };

  const renderControl = (def: SamplingFieldDef) => {
    if (parsed.status !== 'object' && parsed.status !== 'empty') return null;
    const value = parsed.value;
    const controlId = `scene-agent-sampling-${def.key}`;
    if (def.kind === 'number' || def.kind === 'integer') {
      return (
        <InputNumber
          id={controlId}
          className="scene-agent-input-number"
          value={readSamplingNumber(value, def.key) ?? undefined}
          min={def.min}
          max={def.max}
          step={def.step}
          onChange={(next: number | null) =>
            updateValue(
              def.key,
              typeof next === 'number' && Number.isFinite(next) ? next : null,
            )
          }
        />
      );
    }
    if (def.kind === 'thinking') {
      return (
        <Select
          id={controlId}
          className="scene-agent-select"
          value={normalizeThinkingSelectValue(value)}
          options={[
            {
              value: SAMPLING_SELECT_INHERIT,
              label: intl.formatMessage({
                id: 'apps.sceneInstance.sampling.inherit',
              }),
            },
            {
              value: SAMPLING_THINKING_VALUE.ENABLED,
              label: intl.formatMessage({
                id: 'apps.sceneInstance.sampling.enabled',
              }),
            },
            {
              value: SAMPLING_THINKING_VALUE.DISABLED,
              label: intl.formatMessage({
                id: 'apps.sceneInstance.sampling.disabled',
              }),
            },
          ]}
          onChange={(next: string) => updateValue(def.key, next || undefined)}
        />
      );
    }
    if (def.kind === 'boolean') {
      return (
        <Select
          id={controlId}
          className="scene-agent-select"
          value={normalizeBooleanSelectValue(value, def.key)}
          options={[
            {
              value: SAMPLING_SELECT_INHERIT,
              label: intl.formatMessage({
                id: 'apps.sceneInstance.sampling.inherit',
              }),
            },
            {
              value: SAMPLING_SELECT_TRUE,
              label: intl.formatMessage({
                id: 'apps.sceneInstance.sampling.boolTrue',
              }),
            },
            {
              value: SAMPLING_SELECT_FALSE,
              label: intl.formatMessage({
                id: 'apps.sceneInstance.sampling.boolFalse',
              }),
            },
          ]}
          onChange={(next: string) =>
            updateValue(
              def.key,
              next === SAMPLING_SELECT_TRUE
                ? true
                : next === SAMPLING_SELECT_FALSE
                  ? false
                  : undefined,
            )
          }
        />
      );
    }
    return (
      <Input
        id={controlId}
        className="scene-agent-input"
        value={readSamplingText(value, def.key)}
        placeholder={
          def.key === 'reasoning_effort'
            ? intl.formatMessage({
                id: 'apps.sceneInstance.sampling.reasoningEffortPlaceholder',
              })
            : undefined
        }
        onChange={(event) => updateValue(def.key, event.target.value)}
      />
    );
  };

  const renderReadOnly = () => {
    if (parsed.status === 'empty') {
      return (
        <div className="scene-agent-empty-inline">
          {intl.formatMessage({
            id: 'apps.sceneInstance.configEmptyReadOnly',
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
          <pre className="scene-agent-code">{parsed.text}</pre>
        </>
      );
    }
    if (parsed.status === 'legacy') {
      return (
        <>
          <div className="scene-agent-info-banner">{legacyText}</div>
          <pre className="scene-agent-code">{parsed.text}</pre>
        </>
      );
    }
    const entries = Object.entries(parsed.value);
    if (!entries.length) {
      return (
        <div className="scene-agent-empty-inline">
          {intl.formatMessage({
            id: 'apps.sceneInstance.configEmptyReadOnly',
          })}
        </div>
      );
    }
    return (
      <div className="scene-agent-kv-grid">
        {entries.map(([key, value]) => {
          const def = readSamplingFieldDef(key);
          return (
            <div className="scene-agent-kv" key={key}>
              <span className="scene-agent-kv-label">
                {def
                  ? intl.formatMessage({ id: def.labelId })
                  : intl.formatMessage(
                      { id: 'apps.sceneInstance.configCustomField' },
                      { key },
                    )}
              </span>
              <pre className="scene-agent-kv-value">
                {formatReadOnlyValue(value)}
              </pre>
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
            {intl.formatMessage({ id: 'apps.sceneInstance.configTitle' })}
          </h3>
          <p className="scene-agent-section-hint">
            {intl.formatMessage({ id: 'apps.sceneInstance.configHint' })}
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
                { id: 'apps.sceneInstance.configTooLong' },
                { max: SCENE_INSTANCE_LIMITS.instanceConfig },
              )}
            </div>
          ) : null}
          {parsed.status === 'invalid' ? (
            <div className="scene-agent-error-banner" role="alert">
              {invalidText}
            </div>
          ) : null}
          {parsed.status === 'legacy' ? (
            <>
              <div className="scene-agent-info-banner">{legacyText}</div>
              <pre className="scene-agent-code">{parsed.text}</pre>
            </>
          ) : null}
          {parsed.status === 'object' || parsed.status === 'empty' ? (
            <div className="scene-agent-sampling-grid">
              {SAMPLING_FIELD_DEFS.map((def) => {
                const controlId = `scene-agent-sampling-${def.key}`;
                const canClear =
                  (parsed.status === 'object' || parsed.status === 'empty') &&
                  Object.hasOwn(parsed.value, def.key);
                return (
                  <div className="scene-agent-field" key={def.key}>
                    <div className="scene-agent-field-head">
                      <label
                        className="scene-agent-field-label"
                        htmlFor={controlId}
                      >
                        {intl.formatMessage({ id: def.labelId })}
                      </label>
                      {canClear ? (
                        <button
                          type="button"
                          className="scene-agent-link-btn"
                          onClick={() => updateValue(def.key, null)}
                        >
                          {intl.formatMessage({
                            id: 'apps.sceneInstance.sampling.clear',
                          })}
                        </button>
                      ) : null}
                    </div>
                    {renderControl(def)}
                    {def.hintId ? (
                      <span className="scene-agent-field-hint">
                        {intl.formatMessage({ id: def.hintId })}
                      </span>
                    ) : null}
                    {renderIssue(issues[def.key])}
                  </div>
                );
              })}
            </div>
          ) : null}

          {advancedOpen ? (
            <div className="scene-agent-advanced">
              <label
                className="scene-agent-field"
                htmlFor="scene-agent-config-json"
              >
                <span className="scene-agent-field-label">
                  {intl.formatMessage({ id: 'apps.sceneInstance.jsonEditor' })}
                </span>
                <Input.TextArea
                  id="scene-agent-config-json"
                  className="scene-agent-textarea scene-agent-mono"
                  value={parsed.text}
                  placeholder={INSTANCE_CONFIG_EXAMPLE}
                  maxLength={SCENE_INSTANCE_LIMITS.instanceConfig}
                  rows={SCENE_INSTANCE_TEXTAREA_ROWS}
                  onChange={(event) => onTextChange(event.target.value)}
                />
              </label>
              <span className="scene-agent-field-hint">
                {intl.formatMessage({
                  id: 'apps.sceneInstance.sampling.advancedHint',
                })}
              </span>
              {parsed.status === 'invalid' ? (
                <div className="scene-agent-field-error" role="alert">
                  {invalidText}
                </div>
              ) : null}
              {Object.keys(issues).length ? (
                <div className="scene-agent-field-error" role="alert">
                  {intl.formatMessage({
                    id: 'apps.sceneInstance.configFieldsInvalid',
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
