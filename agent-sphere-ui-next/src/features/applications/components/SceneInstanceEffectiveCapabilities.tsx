import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Spin } from 'antd';
import { TagPill } from '@/components/ui/TagPill';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import {
  type InstanceCapabilityBinding,
  instanceApi,
} from '@/services/agentSphere/instances';
import { toErrorMessage } from '@/services/http';
import { ApplicationsErrorState } from '../ErrorState';
import {
  capabilityTypeLabelKey,
  isActiveInstanceStatus,
  isDisabledInstanceStatus,
} from '../sceneInstanceModel';

interface SceneInstanceEffectiveCapabilitiesProps {
  instanceId?: number | null;
}

interface EffectiveBinding extends InstanceCapabilityBinding {
  status?: string | null;
}

export function SceneInstanceEffectiveCapabilities({
  instanceId,
}: SceneInstanceEffectiveCapabilitiesProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const query = useQuery({
    queryKey: instanceQueryKeys.capabilitiesFull(
      tenantId,
      instanceId ?? undefined,
    ),
    queryFn: () => instanceApi.capabilitiesFull(instanceId as number),
    enabled: Boolean(instanceId),
  });

  const renderContent = () => {
    if (!instanceId) {
      return (
        <div className="scene-agent-empty-state">
          {intl.formatMessage({ id: 'apps.sceneInstance.effectiveUnbound' })}
        </div>
      );
    }
    if (query.isLoading) {
      return (
        <div className="scene-agent-loading-state" role="status">
          <Spin />
          <span>
            {intl.formatMessage({
              id: 'apps.sceneInstance.effectiveLoading',
            })}
          </span>
        </div>
      );
    }
    if (query.isError) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            query.error,
            intl.formatMessage({
              id: 'apps.sceneInstance.effectiveFailed',
            }),
          )}
          onRetry={() => void query.refetch()}
        />
      );
    }
    const bindings = (query.data ?? []) as EffectiveBinding[];
    if (!bindings.length) {
      return (
        <div className="scene-agent-empty-state">
          {intl.formatMessage({ id: 'apps.sceneInstance.effectiveEmpty' })}
        </div>
      );
    }
    return (
      <div className="scene-agent-card-list">
        {bindings.map((binding, index) => {
          const statusActive = isActiveInstanceStatus(binding.status);
          const statusKey = statusActive
            ? 'apps.sceneInstance.capabilityEnabled'
            : isDisabledInstanceStatus(binding.status)
              ? 'apps.sceneInstance.capabilityDisabled'
              : null;
          const name =
            binding.name || binding.capabilityKey || `#${binding.capabilityId}`;
          return (
            <div
              className="scene-agent-read-card"
              key={binding.id ?? `${binding.capabilityType}-${index}`}
            >
              <div className="scene-agent-read-card-head">
                <TagPill tone="blue">
                  {intl.formatMessage({
                    id: capabilityTypeLabelKey(binding.capabilityType),
                  })}
                </TagPill>
                <strong>{name}</strong>
                {statusKey ? (
                  <TagPill tone={statusActive ? 'green' : 'default'}>
                    {intl.formatMessage({ id: statusKey })}
                  </TagPill>
                ) : null}
              </div>
              <div className="scene-agent-read-card-meta">
                {binding.capabilityKey ? (
                  <span>
                    {intl.formatMessage({
                      id: 'apps.sceneInstance.bindingKey',
                    })}
                    : <code>{binding.capabilityKey}</code>
                  </span>
                ) : null}
                <span>
                  {intl.formatMessage({ id: 'apps.sceneInstance.bindingId' })}:{' '}
                  <code>{binding.capabilityId}</code>
                </span>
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
            {intl.formatMessage({ id: 'apps.sceneInstance.effectiveTitle' })}
          </h3>
          <p className="scene-agent-section-hint">
            {intl.formatMessage({ id: 'apps.sceneInstance.effectiveHint' })}
          </p>
        </div>
      </div>
      {renderContent()}
    </section>
  );
}
