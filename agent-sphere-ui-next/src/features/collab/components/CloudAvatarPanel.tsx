import { useIntl } from '@umijs/max';
import { App as AntApp, Select, Tag } from 'antd';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import {
  type SuperAgentInstances,
  type SuperAgentRecord,
  superAgentApi,
} from '@/services/agentSphere/im';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';

export function CloudAvatarPanel({ agent }: { agent: SuperAgentRecord }) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [routes, setRoutes] = useState<any[]>([]);
  const [instances, setInstances] = useState<SuperAgentInstances | null>(null);
  const [routeId, setRouteId] = useState<number | undefined>();
  const [mixed, setMixed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const [list, instanceInfo] = await Promise.all([
          modelApi.routes(),
          superAgentApi.instances(agent.id).catch(() => null),
        ]);
        if (!active) return;
        setRoutes(list ?? []);
        setInstances(instanceInfo);
        const routerRoute = instanceInfo?.routerInstance?.modelRouteId;
        const workerRoute = instanceInfo?.workerInstance?.modelRouteId;
        const same = routerRoute != null && routerRoute === workerRoute;
        setRouteId(same ? routerRoute : undefined);
        setMixed(!same && (routerRoute != null || workerRoute != null));
      } catch {
        if (active) {
          setRoutes([]);
          setInstances(null);
          setRouteId(undefined);
          setMixed(false);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [agent.id]);

  const changeRoute = async (value: number) => {
    if (saving) return;
    const route = routes.find((item) => item.id === value);
    if (route?.apiKeyConfigured === false) {
      message.warning(intl.formatMessage({ id: 'collab.modelNoKey' }));
      return;
    }
    setSaving(true);
    try {
      await superAgentApi.setModelRoute(agent.id, value);
      setRouteId(value);
      setMixed(false);
      setInstances((previous) =>
        previous
          ? {
              ...previous,
              routerInstance: previous.routerInstance
                ? { ...previous.routerInstance, modelRouteId: value }
                : previous.routerInstance,
              workerInstance: previous.workerInstance
                ? { ...previous.workerInstance, modelRouteId: value }
                : previous.workerInstance,
            }
          : previous,
      );
      message.success(intl.formatMessage({ id: 'collab.modelSaved' }));
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'collab.saveFailed' })),
      );
    } finally {
      setSaving(false);
    }
  };

  const instanceRows = [
    {
      key: 'router',
      label: intl.formatMessage({ id: 'collab.routerInstance' }),
      instance: instances?.routerInstance,
    },
    {
      key: 'worker',
      label: intl.formatMessage({ id: 'collab.workerInstance' }),
      instance: instances?.workerInstance,
    },
  ];

  return (
    <div className="collab-detail-section">
      <div className="collab-detail-label">
        {intl.formatMessage({ id: 'collab.model' })}
      </div>
      <Select
        style={{ width: '100%' }}
        loading={loading}
        value={routeId}
        disabled={saving}
        placeholder={
          mixed
            ? intl.formatMessage({ id: 'collab.modelMixed' })
            : intl.formatMessage({ id: 'collab.modelPlaceholder' })
        }
        onChange={(value: number) => void changeRoute(value)}
        options={routes.map((route) => ({
          value: route.id,
          disabled: route.apiKeyConfigured === false,
          label: `${route.providerName ? `${route.providerName} · ` : ''}${route.modelName || route.name || `#${route.id}`}`,
        }))}
        showSearch
        optionFilterProp="label"
      />
      <div className="collab-field-hint">
        {intl.formatMessage({ id: 'collab.modelHint' })}
      </div>

      <div className="collab-detail-label collab-detail-label-gap">
        {intl.formatMessage({ id: 'collab.instances' })}
      </div>
      <div className="collab-instance-list">
        {instanceRows.map((row) => (
          <div className="collab-instance-row" key={row.key}>
            <div className="collab-instance-main">
              <span className="collab-instance-role">{row.label}</span>
              <span className="collab-instance-name">
                {row.instance?.name || `#${row.instance?.id ?? '-'}`}
              </span>
              <TagPill tone="blue">
                {intl.formatMessage({ id: 'collab.builtin' })}
              </TagPill>
            </div>
            <TagPill
              tone={row.instance?.status === 'ACTIVE' ? 'green' : 'default'}
            >
              {row.instance?.status ||
                intl.formatMessage({ id: 'collab.instanceUnknown' })}
            </TagPill>
          </div>
        ))}
        {!instances && !loading ? (
          <Tag>{intl.formatMessage({ id: 'collab.instancesEmpty' })}</Tag>
        ) : null}
      </div>
      <div className="collab-field-hint">
        {intl.formatMessage({ id: 'collab.builtinHint' })}
      </div>
    </div>
  );
}
