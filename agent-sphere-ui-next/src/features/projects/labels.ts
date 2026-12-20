import {
  REQUIREMENT_STATUS_COLORS,
  REQUIREMENT_STATUS_LABEL_KEYS,
} from '@/constants/project';

type MessageFormatter = {
  formatMessage: (descriptor: { id: string }) => string;
};

export function requirementStatusLabel(
  intl: MessageFormatter,
  status?: string | null,
): string {
  if (!status) return status || '';
  return intl.formatMessage({
    id:
      REQUIREMENT_STATUS_LABEL_KEYS[status] ||
      'projects.requirementStatus.draft',
  });
}

export function requirementStatusColor(status?: string | null): string {
  if (!status) return '#8b96a9';
  return REQUIREMENT_STATUS_COLORS[status] || '#8b96a9';
}
