import {
  ExperimentOutlined,
  ReloadOutlined,
  RobotOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { TagPill } from '@/components/ui/TagPill';
import { instanceStatusLabelKey } from '../model';
import { isActiveInstanceStatus } from '../sceneInstanceModel';
import type { ApplicationInstanceVO } from '../types';

interface SceneInstanceOverviewProps {
  instance: ApplicationInstanceVO | null | undefined;
  bound: boolean;
  helperText: string;
  promptChars: number;
  promptMax: number;
  capabilityCount: number;
  samplingCount: number;
  refreshing: boolean;
  refreshDisabled: boolean;
  onRefresh: () => void;
  showTraining: boolean;
  trainingDisabled: boolean;
  onTraining: () => void;
}

export function SceneInstanceOverview({
  instance,
  bound,
  helperText,
  promptChars,
  promptMax,
  capabilityCount,
  samplingCount,
  refreshing,
  refreshDisabled,
  onRefresh,
  showTraining,
  trainingDisabled,
  onTraining,
}: SceneInstanceOverviewProps) {
  const intl = useIntl();
  const instanceId = instance?.instanceId;
  const name = bound
    ? instance?.instanceName || (instanceId ? `#${instanceId}` : '')
    : intl.formatMessage({ id: 'apps.sceneInstance.unboundTitle' });
  const modelLine = [instance?.modelName, instance?.providerName]
    .filter(Boolean)
    .join(' · ');
  const effectiveStatus = instance?.instanceStatus || instance?.status;
  const statusKey = effectiveStatus
    ? instanceStatusLabelKey(effectiveStatus)
    : null;
  const refreshLabel = intl.formatMessage({
    id: 'apps.sceneInstance.refresh',
  });

  return (
    <section className="scene-agent-overview" aria-label={name}>
      <div className="scene-agent-overview-main">
        <div className="scene-agent-overview-icon" aria-hidden="true">
          <RobotOutlined />
        </div>
        <div className="scene-agent-overview-copy">
          <div className="scene-agent-overview-title">
            <strong>{name}</strong>
            <TagPill tone="purple">
              {intl.formatMessage({ id: 'apps.sceneInstanceBuiltin' })}
            </TagPill>
            {statusKey ? (
              <TagPill
                tone={
                  isActiveInstanceStatus(effectiveStatus) ? 'green' : 'default'
                }
              >
                {intl.formatMessage({ id: statusKey })}
              </TagPill>
            ) : null}
          </div>
          {modelLine ? (
            <div className="scene-agent-overview-model">{modelLine}</div>
          ) : null}
          <p className="scene-agent-overview-hint">{helperText}</p>
        </div>
        {showTraining ? (
          <Button
            className="scene-agent-soft-btn"
            icon={<ExperimentOutlined />}
            disabled={trainingDisabled}
            onClick={onTraining}
          >
            {intl.formatMessage({ id: 'apps.sceneInstance.training' })}
          </Button>
        ) : null}
        <button
          type="button"
          className={`scene-agent-icon-btn${refreshing ? ' is-refreshing' : ''}`}
          aria-label={refreshLabel}
          title={refreshLabel}
          aria-busy={refreshing}
          disabled={refreshDisabled}
          onClick={onRefresh}
        >
          <ReloadOutlined />
        </button>
      </div>
      <div className="scene-agent-summary-row">
        <span className="scene-agent-chip">
          {intl.formatMessage(
            { id: 'apps.sceneInstance.summaryPrompt' },
            { count: promptChars, max: promptMax },
          )}
        </span>
        <span className="scene-agent-chip">
          {intl.formatMessage(
            { id: 'apps.sceneInstance.summaryCapabilities' },
            { count: capabilityCount },
          )}
        </span>
        <span className="scene-agent-chip">
          {intl.formatMessage(
            { id: 'apps.sceneInstance.summarySampling' },
            { count: samplingCount },
          )}
        </span>
      </div>
    </section>
  );
}
