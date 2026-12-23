import { useIntl } from '@umijs/max';
import { TagPill } from '@/components/ui/TagPill';
import {
  automationLogStatusLabelKey,
  automationLogStatusTone,
  automationStatusLabelKey,
  automationStatusTone,
} from '../model';

export interface AutomationStatusPillProps {
  status?: string | null;
}

export function AutomationStatusPill({ status }: AutomationStatusPillProps) {
  const intl = useIntl();
  return (
    <TagPill tone={automationStatusTone(status)}>
      {intl.formatMessage({ id: automationStatusLabelKey(status) })}
    </TagPill>
  );
}

export function AutomationLogStatusPill({ status }: AutomationStatusPillProps) {
  const intl = useIntl();
  return (
    <TagPill tone={automationLogStatusTone(status)}>
      {intl.formatMessage({ id: automationLogStatusLabelKey(status) })}
    </TagPill>
  );
}
