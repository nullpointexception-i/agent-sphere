import type {
  TaskAutomationPageParams,
  TaskPageParams,
} from '@/services/agentSphere/tasks';
import { tenantQueryKey } from '@/utils/queryKeys';

const TASKS_ROOT = 'tasks';

export const taskQueryKeys = {
  all: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, TASKS_ROOT),
  singlePrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, TASKS_ROOT, 'single'),
  singlePage: (tenantId: number | null | undefined, params: TaskPageParams) =>
    tenantQueryKey(tenantId, TASKS_ROOT, 'single', 'page', params),
  singleDetail: (
    tenantId: number | null | undefined,
    taskId: number | null | undefined,
  ) => tenantQueryKey(tenantId, TASKS_ROOT, 'single', 'detail', taskId),
  automationPrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, TASKS_ROOT, 'automation'),
  automationPage: (
    tenantId: number | null | undefined,
    params: TaskAutomationPageParams,
  ) => tenantQueryKey(tenantId, TASKS_ROOT, 'automation', 'page', params),
  automationDetail: (
    tenantId: number | null | undefined,
    automationId: number | null | undefined,
  ) =>
    tenantQueryKey(tenantId, TASKS_ROOT, 'automation', 'detail', automationId),
  automationLogs: (
    tenantId: number | null | undefined,
    automationId: number | null | undefined,
    limit: number,
  ) =>
    tenantQueryKey(
      tenantId,
      TASKS_ROOT,
      'automation',
      'logs',
      automationId,
      limit,
    ),
} as const;
