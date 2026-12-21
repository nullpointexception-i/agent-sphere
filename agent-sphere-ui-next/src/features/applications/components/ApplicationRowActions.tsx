import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { APPLICATION_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useApplicationAccess } from '../hooks/useApplicationAccess';
import {
  canDeleteApplication,
  canEditApplication,
  canToggleApplicationStatus,
} from '../model';
import type { ApplicationVO } from '../types';

interface ApplicationRowActionsProps {
  app: ApplicationVO;
  canReadScenes?: boolean;
  canReadMembers?: boolean;
  onOpenScenes?: (app: ApplicationVO) => void;
  onOpenMembers?: (app: ApplicationVO) => void;
  onEdit?: (app: ApplicationVO) => void;
  onToggleStatus?: (app: ApplicationVO) => void;
  onDelete?: (app: ApplicationVO) => void;
  busyStatusId?: number | null;
  allowPlatformScope?: boolean;
}

export function ApplicationRowActions({
  app,
  canReadScenes = false,
  canReadMembers = false,
  onOpenScenes,
  onOpenMembers,
  onEdit,
  onToggleStatus,
  onDelete,
  busyStatusId = null,
  allowPlatformScope = false,
}: ApplicationRowActionsProps) {
  const intl = useIntl();
  const { permissions } = useAuth();
  const access = useApplicationAccess(app, { allowPlatformScope });
  const canUpdate = hasPermission(permissions, PERMISSIONS.APPLICATION_UPDATE);
  const canDelete = hasPermission(permissions, PERMISSIONS.APPLICATION_DELETE);
  const editable = canEditApplication(app, {
    ...access.writeOptions,
    canUpdate,
  });
  const toggleable = canToggleApplicationStatus(app, {
    ...access.writeOptions,
    canUpdate,
  });
  const removable = canDeleteApplication(app, {
    ...access.writeOptions,
    canDelete,
  });
  const busy = busyStatusId !== null && busyStatusId === app.id;
  const disabledWhileBusy = busyStatusId !== null && !busy;

  return (
    <div className="table-actions">
      {canReadScenes && onOpenScenes ? (
        <Button size="small" onClick={() => onOpenScenes(app)}>
          {intl.formatMessage({ id: 'apps.scenes' })}
        </Button>
      ) : null}
      {canReadMembers && onOpenMembers ? (
        <Button size="small" onClick={() => onOpenMembers(app)}>
          {intl.formatMessage({ id: 'apps.members' })}
        </Button>
      ) : null}
      {editable && onEdit ? (
        <Button size="small" onClick={() => onEdit(app)}>
          {intl.formatMessage({ id: 'common.edit' })}
        </Button>
      ) : null}
      {toggleable && onToggleStatus ? (
        <Button
          size="small"
          loading={busy}
          disabled={disabledWhileBusy}
          onClick={() => onToggleStatus(app)}
        >
          {intl.formatMessage({
            id:
              app.status === APPLICATION_STATUS.ACTIVE
                ? 'apps.disable'
                : 'apps.enable',
          })}
        </Button>
      ) : null}
      {removable && onDelete ? (
        <Button size="small" danger onClick={() => onDelete(app)}>
          {intl.formatMessage({ id: 'common.delete' })}
        </Button>
      ) : null}
    </div>
  );
}
