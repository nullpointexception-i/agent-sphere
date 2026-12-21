import { useIntl } from '@umijs/max';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { ProviderPanel } from './ProviderPanel';
import { RoutePanel } from './RoutePanel';
import { MODELS_SCOPE, MODELS_VIEW } from '../models.constants';

export function SharedModelsPanel() {
  const intl = useIntl();
  const orgContext = useCurrentOrgContext();
  const hintKey = orgContext.isOrganization
    ? 'settingsModels.sharedInheritedHint'
    : 'settingsModels.sharedReadOnlyHint';
  return (
    <div className="models-shared-panel">
      <div className="hint-banner">
        {intl.formatMessage({ id: hintKey })}
      </div>
      <ProviderPanel
        mode={MODELS_VIEW.SHARED}
        scope={MODELS_SCOPE.SHARED}
        readOnly
      />
      <RoutePanel
        mode={MODELS_VIEW.SHARED}
        scope={MODELS_SCOPE.SHARED}
        readOnly
      />
    </div>
  );
}
