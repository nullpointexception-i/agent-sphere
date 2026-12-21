import { useIntl } from '@umijs/max';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import {
  MODELS_SCOPE,
  MODELS_VIEW,
} from '@/features/settings/models/models.constants';
import { ProviderPanel } from '@/features/settings/models/components/ProviderPanel';
import { RoutePanel } from '@/features/settings/models/components/RoutePanel';
import '@/features/settings/models/models.css';
import { isSharedResourceReadOnly } from '../sharedResourcesModel';

export function SharedModelsTab() {
  const intl = useIntl();
  const orgContext = useCurrentOrgContext();
  const readOnly = isSharedResourceReadOnly(orgContext);

  return (
    <div className="shared-models-tab">
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({
          id: readOnly
            ? 'tenantAdmin.shared.models.inheritedDescription'
            : 'tenantAdmin.shared.models.description',
        })}
      </p>
      <ProviderPanel
        mode={MODELS_VIEW.SHARED}
        scope={MODELS_SCOPE.SHARED}
        readOnly={readOnly}
      />
      <RoutePanel
        mode={MODELS_VIEW.SHARED}
        scope={MODELS_SCOPE.SHARED}
        readOnly={readOnly}
      />
    </div>
  );
}
