import { useIntl } from '@umijs/max';
import { Button, Input, Select } from 'antd';
import {
  SCENE_INSTANCE_LIMITS,
  SCENE_INSTANCE_TEXTAREA_ROWS,
  type SceneInstanceFormAnalysis,
  type SceneInstanceFormValues,
  TEMPLATE_INSTANCE_NONE_VALUE,
} from '../sceneInstanceModel';
import type { ApplicationInstanceCandidateVO } from '../types';
import { SceneInstanceCapabilitySection } from './SceneInstanceCapabilitySection';
import { SceneInstanceSamplingSection } from './SceneInstanceSamplingSection';

interface SceneInstanceTemplatePanelProps {
  readOnly: boolean;
  appConfig?: string | null;
  values: SceneInstanceFormValues;
  analysis: SceneInstanceFormAnalysis;
  promptMax: number;
  onPromptChange: (value: string) => void;
  onCapabilitySpecsChange: (text: string) => void;
  onInstanceConfigTextChange: (text: string) => void;
  onInstanceConfigObjectChange: (value: Record<string, unknown>) => void;
  onTemplateInstanceChange: (value: number | null) => void;
  candidates: ApplicationInstanceCandidateVO[];
  candidatesLoading: boolean;
  candidatesError: boolean;
  onRetryCandidates: () => void;
}

function candidateLabel(candidate: ApplicationInstanceCandidateVO): string {
  const name = candidate.name || `#${candidate.id}`;
  const model = [candidate.modelName, candidate.providerName]
    .filter(Boolean)
    .join(' · ');
  return model ? `${name} (${model})` : name;
}

export function SceneInstanceTemplatePanel({
  readOnly,
  appConfig,
  values,
  analysis,
  promptMax,
  onPromptChange,
  onCapabilitySpecsChange,
  onInstanceConfigTextChange,
  onInstanceConfigObjectChange,
  onTemplateInstanceChange,
  candidates,
  candidatesLoading,
  candidatesError,
  onRetryCandidates,
}: SceneInstanceTemplatePanelProps) {
  const intl = useIntl();
  const promptChars = values.systemPrompt.length;

  const templateInstanceLabel = (() => {
    if (values.templateInstanceId == null) {
      return intl.formatMessage({
        id: 'apps.sceneInstance.templateInstanceNone',
      });
    }
    const candidate = candidates.find(
      (item) => item.id === values.templateInstanceId,
    );
    return candidate
      ? candidateLabel(candidate)
      : `#${values.templateInstanceId}`;
  })();

  const renderPromptSection = () => {
    if (readOnly) {
      return (
        <section className="scene-agent-section">
          <div className="scene-agent-section-head">
            <div>
              <h3 className="scene-agent-section-title">
                {intl.formatMessage({ id: 'apps.instancePrompt' })}
              </h3>
              <p className="scene-agent-section-hint">
                {intl.formatMessage({ id: 'apps.sceneInstance.promptHint' })}
              </p>
            </div>
            <span className="scene-agent-counter">
              {intl.formatMessage(
                { id: 'apps.sceneInstance.promptCount' },
                { count: promptChars, max: promptMax },
              )}
            </span>
          </div>
          {values.systemPrompt.trim() ? (
            <pre className="scene-agent-prompt-readonly">
              {values.systemPrompt}
            </pre>
          ) : (
            <div className="scene-agent-empty-inline">
              {intl.formatMessage({ id: 'apps.sceneInstance.promptEmpty' })}
            </div>
          )}
        </section>
      );
    }
    const promptId = 'scene-agent-system-prompt';
    return (
      <section className="scene-agent-section">
        <div className="scene-agent-section-head">
          <div>
            <label className="scene-agent-section-title" htmlFor={promptId}>
              {intl.formatMessage({ id: 'apps.instancePrompt' })}
            </label>
            <p className="scene-agent-section-hint">
              {intl.formatMessage({ id: 'apps.sceneInstance.promptHint' })}
            </p>
          </div>
          <span
            className={`scene-agent-counter${analysis.errors.promptTooLong ? ' is-error' : ''}`}
          >
            {intl.formatMessage(
              { id: 'apps.sceneInstance.promptCount' },
              { count: promptChars, max: promptMax },
            )}
          </span>
        </div>
        {analysis.errors.promptTooLong ? (
          <div className="scene-agent-error-banner" role="alert">
            {intl.formatMessage(
              { id: 'apps.sceneInstance.promptTooLong' },
              { max: SCENE_INSTANCE_LIMITS.systemPrompt },
            )}
          </div>
        ) : null}
        <Input.TextArea
          id={promptId}
          className="scene-agent-textarea"
          value={values.systemPrompt}
          maxLength={promptMax}
          rows={SCENE_INSTANCE_TEXTAREA_ROWS}
          placeholder={intl.formatMessage({
            id: 'apps.sceneInstance.promptPlaceholder',
          })}
          onChange={(event) => onPromptChange(event.target.value)}
        />
      </section>
    );
  };

  const renderTemplateInstanceSection = () => {
    if (readOnly) {
      return (
        <section className="scene-agent-section">
          <div className="scene-agent-section-head">
            <div>
              <h3 className="scene-agent-section-title">
                {intl.formatMessage({
                  id: 'apps.sceneInstance.templateSummary',
                })}
              </h3>
            </div>
          </div>
          <div className="scene-agent-kv-grid">
            <div className="scene-agent-kv">
              <span className="scene-agent-kv-label">
                {intl.formatMessage({
                  id: 'apps.sceneInstance.templateInstance',
                })}
              </span>
              <pre className="scene-agent-kv-value">
                {templateInstanceLabel}
              </pre>
            </div>
          </div>
        </section>
      );
    }
    const selectId = 'scene-agent-template-instance';
    const options = [
      {
        value: TEMPLATE_INSTANCE_NONE_VALUE,
        label: intl.formatMessage({
          id: 'apps.sceneInstance.templateInstanceNone',
        }),
      },
      ...candidates.map((candidate) => ({
        value: String(candidate.id),
        label: candidateLabel(candidate),
      })),
    ];
    if (
      values.templateInstanceId != null &&
      !candidates.some(
        (candidate) => candidate.id === values.templateInstanceId,
      )
    ) {
      options.push({
        value: String(values.templateInstanceId),
        label: `#${values.templateInstanceId}`,
      });
    }
    return (
      <section className="scene-agent-section">
        <div className="scene-agent-section-head">
          <div>
            <label className="scene-agent-section-title" htmlFor={selectId}>
              {intl.formatMessage({
                id: 'apps.sceneInstance.templateInstance',
              })}
            </label>
            <p className="scene-agent-section-hint">
              {intl.formatMessage({
                id: 'apps.sceneInstance.templateInstanceHint',
              })}
            </p>
          </div>
        </div>
        <Select
          id={selectId}
          className="scene-agent-select scene-agent-select-wide"
          value={String(
            values.templateInstanceId ?? TEMPLATE_INSTANCE_NONE_VALUE,
          )}
          options={options}
          onChange={(value: string) => {
            if (value === TEMPLATE_INSTANCE_NONE_VALUE) {
              onTemplateInstanceChange(null);
              return;
            }
            const parsed = Number(value);
            onTemplateInstanceChange(
              Number.isFinite(parsed) ? Math.trunc(parsed) : null,
            );
          }}
        />
        {candidatesLoading ? (
          <span className="scene-agent-field-hint">
            {intl.formatMessage({
              id: 'apps.sceneInstance.templateInstanceLoading',
            })}
          </span>
        ) : null}
        {candidatesError ? (
          <div className="scene-agent-field-error" role="alert">
            <span>
              {intl.formatMessage({
                id: 'apps.sceneInstance.templateInstanceLoadFailed',
              })}
            </span>
            <Button onClick={onRetryCandidates}>
              {intl.formatMessage({ id: 'common.retry' })}
            </Button>
          </div>
        ) : null}
      </section>
    );
  };

  return (
    <div className="scene-agent-template-panel">
      {renderPromptSection()}
      <SceneInstanceCapabilitySection
        readOnly={readOnly}
        appConfig={appConfig}
        parsed={analysis.capabilitySpecs}
        onTextChange={onCapabilitySpecsChange}
      />
      <SceneInstanceSamplingSection
        readOnly={readOnly}
        parsed={analysis.instanceConfig}
        issues={analysis.samplingIssues}
        onTextChange={onInstanceConfigTextChange}
        onObjectChange={onInstanceConfigObjectChange}
      />
      {renderTemplateInstanceSection()}
    </div>
  );
}
