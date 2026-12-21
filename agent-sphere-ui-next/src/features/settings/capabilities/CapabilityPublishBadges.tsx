import { useIntl } from '@umijs/max';
import { TagPill } from '@/components/ui/TagPill';
import type { CapabilityType } from '@/constants/status';
import {
  type CapabilityRecord,
  getCapabilityPublishMeta,
  getPublishStateView,
} from './model';

export interface CapabilityPublishBadgesProps {
  type: CapabilityType;
  record: CapabilityRecord;
}

export function CapabilityPublishBadges({
  type,
  record,
}: CapabilityPublishBadgesProps) {
  const intl = useIntl();
  const meta = getCapabilityPublishMeta(type, record);
  const view = getPublishStateView(meta);
  const version = view.hubVersion ?? '-';

  return (
    <>
      {view.status === 'published' ? (
        <TagPill tone="blue">
          {intl.formatMessage(
            { id: 'capabilities.hubPublished' },
            { version },
          )}
        </TagPill>
      ) : null}
      {view.status === 'outdated' ? (
        <TagPill tone="amber">
          {intl.formatMessage(
            { id: 'capabilities.hubOutdated' },
            { version },
          )}
        </TagPill>
      ) : null}
      {meta.isInstalledCopy ? (
        <TagPill tone="purple">
          {intl.formatMessage({ id: 'capabilities.installedFromHub' })}
        </TagPill>
      ) : null}
      {view.status === 'local' && !meta.isInstalledCopy ? (
        <TagPill>{intl.formatMessage({ id: 'capabilities.localOnly' })}</TagPill>
      ) : null}
    </>
  );
}
