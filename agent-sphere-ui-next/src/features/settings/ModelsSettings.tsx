import { history, useIntl } from '@umijs/max';
import { Button } from 'antd';
import { useEffect, useState } from 'react';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { ProviderPanel } from './models/components/ProviderPanel';
import { RoutePanel } from './models/components/RoutePanel';
import { SharedModelsPanel } from './models/components/SharedModelsPanel';
import {
  buildSharedModelsAdminPath,
  MODELS_SCOPE,
  MODELS_VIEW,
  type ModelsView,
} from './models/models.constants';
import './models/models.css';

export function ModelsSettings() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const orgContext = useCurrentOrgContext();
  const tenantId = useTenantId();
  const [view, setView] = useState<ModelsView>(MODELS_VIEW.PERSONAL);

  const canManageShared = hasPermission(
    permissions,
    PERMISSIONS.MODEL_PROVIDER_TENANT,
  );
  const canViewShared = Boolean(
    orgContext.isEnterprise || orgContext.isOrganization,
  );

  useEffect(() => {
    setView(MODELS_VIEW.PERSONAL);
  }, [tenantId]);

  useEffect(() => {
    if (view === MODELS_VIEW.SHARED && !canViewShared) {
      setView(MODELS_VIEW.PERSONAL);
    }
  }, [canViewShared, view]);

  return (
    <div className="models-settings">
      <div className="settings-sticky-head">
        <h3>{intl.formatMessage({ id: 'settings.models' })}</h3>
        <p>{intl.formatMessage({ id: 'settingsModels.pageDesc' })}</p>
        <div className="section-title models-tab-bar">
          <div className="pill-tabs">
            <button
              type="button"
              className={view === MODELS_VIEW.PERSONAL ? 'active' : ''}
              onClick={() => setView(MODELS_VIEW.PERSONAL)}
            >
              {intl.formatMessage({ id: 'settingsModels.tabs.personal' })}
            </button>
            {canViewShared ? (
              <button
                type="button"
                className={view === MODELS_VIEW.SHARED ? 'active' : ''}
                onClick={() => setView(MODELS_VIEW.SHARED)}
              >
                {intl.formatMessage({ id: 'settingsModels.tabs.shared' })}
              </button>
            ) : null}
          </div>
          {canManageShared ? (
            <div className="inline-actions">
              <Button
                size="small"
                onClick={() => history.push(buildSharedModelsAdminPath())}
              >
                {intl.formatMessage({ id: 'settingsModels.sharedManageLink' })}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      {view === MODELS_VIEW.PERSONAL ? (
        <>
          <ProviderPanel
            mode={MODELS_VIEW.PERSONAL}
            scope={MODELS_SCOPE.PERSONAL}
          />
          <RoutePanel
            mode={MODELS_VIEW.PERSONAL}
            scope={MODELS_SCOPE.PERSONAL}
          />
        </>
      ) : (
        <SharedModelsPanel />
      )}
    </div>
  );
}
