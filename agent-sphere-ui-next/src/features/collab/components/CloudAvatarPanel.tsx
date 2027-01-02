import { useIntl } from '@umijs/max';
import { App as AntApp, Select } from 'antd';
import { useEffect, useState } from 'react';
import {
  type SuperAgentRecord,
  superAgentApi,
} from '@/services/agentSphere/im';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import { groupOptionsByProvider } from '@/utils/optionGroups';

export function CloudAvatarPanel({ agent }: { agent: SuperAgentRecord }) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [routes, setRoutes] = useState<any[]>([]);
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
        const routerRoute = instanceInfo?.routerInstance?.modelRouteId;
        const workerRoute = instanceInfo?.workerInstance?.modelRouteId;
        const same = routerRoute != null && routerRoute === workerRoute;
        setRouteId(same ? routerRoute : undefined);
        setMixed(!same && (routerRoute != null || workerRoute != null));
      } catch {
        if (active) {
          setRoutes([]);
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
      message.success(intl.formatMessage({ id: 'collab.modelSaved' }));
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'collab.saveFailed' })),
      );
    } finally {
      setSaving(false);
    }
  };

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
        options={groupOptionsByProvider(
          routes.map((route) => ({
            value: route.id,
            disabled: route.apiKeyConfigured === false,
            label: route.modelName || route.name || `#${route.id}`,
            providerName: route.providerName || undefined,
          })),
          intl.formatMessage({ id: 'models.unknownProvider' }),
        )}
        showSearch
        optionFilterProp="label"
      />
      <div className="collab-field-hint">
        {intl.formatMessage({ id: 'collab.modelHint' })}
      </div>
    </div>
  );
}
