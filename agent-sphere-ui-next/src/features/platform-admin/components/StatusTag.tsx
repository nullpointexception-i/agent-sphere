import { useIntl } from '@umijs/max';
import { TagPill } from '@/components/ui/TagPill';
import { ADMIN_STATUS_LABEL_KEYS, ADMIN_STATUS_TONES } from '../constants';

export function StatusTag({ status }: { status?: string | null }) {
  const intl = useIntl();
  const key = status || '';
  const labelId =
    ADMIN_STATUS_LABEL_KEYS[key] || 'platformAdmin.status.unknown';
  const tone = ADMIN_STATUS_TONES[key] || 'default';
  return <TagPill tone={tone}>{intl.formatMessage({ id: labelId })}</TagPill>;
}
