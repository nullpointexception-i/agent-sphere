import { useIntl } from '@umijs/max';
import { TagPill } from '@/components/ui/TagPill';
import { taskStatusLabelKey, taskStatusTone } from '../model';

export interface TaskStatusPillProps {
  status?: string | null;
}

export function TaskStatusPill({ status }: TaskStatusPillProps) {
  const intl = useIntl();
  return (
    <TagPill tone={taskStatusTone(status)}>
      {intl.formatMessage({ id: taskStatusLabelKey(status) })}
    </TagPill>
  );
}
