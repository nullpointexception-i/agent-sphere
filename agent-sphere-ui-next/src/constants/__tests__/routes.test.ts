import { API_BASE } from '@/constants/api';
import { API_PATHS } from '@/constants/endpoints';
import { ROUTES } from '@/constants/routes';
import {
  SESSION_TYPE,
  WORK_ITEM_CANCELLABLE_STATUSES,
  WORK_ITEM_RETRYABLE_STATUSES,
} from '@/constants/status';

describe('built-in activity routes and endpoints', () => {
  it('builds the avatar activity route', () => {
    expect(ROUTES.AVATAR_ACTIVITY(7)).toBe('/collab/avatars/7/activity');
  });

  it('builds the scene chat and training routes', () => {
    expect(ROUTES.APP_SCENE_CHAT('insight', 12)).toBe(
      '/apps/insight/scenes/12/chat',
    );
    expect(ROUTES.APP_SCENE_TRAINING('insight', 12)).toBe(
      '/apps/insight/scenes/12/training',
    );
    expect(API_PATHS.APPLICATION_SCENE_SESSIONS(12)).toBe(
      `${API_BASE}/application/apps/scenes/12/sessions`,
    );
    expect(API_PATHS.APPLICATION_SCENE_TRAINING_SESSIONS(12)).toBe(
      `${API_BASE}/application/apps/scenes/12/training-sessions`,
    );
  });

  it('builds document, task, and public share routes/endpoints', () => {
    expect(ROUTES.DOCUMENTS).toBe('/documents');
    expect(ROUTES.TASKS).toBe('/tasks');
    expect(ROUTES.DOCUMENT_SHARE('abc123')).toBe('/s/abc123');
    expect(API_PATHS.DOCUMENT_INSTANCE_DOCS(12)).toBe(
      `${API_BASE}/artifacts/documents/instances/12`,
    );
    expect(API_PATHS.DOCUMENT_SESSION_DOCS(34)).toBe(
      `${API_BASE}/artifacts/documents/sessions/34`,
    );
    expect(API_PATHS.DOCUMENT_SHARED_BY_TOKEN('abc 123')).toBe(
      `${API_BASE}/artifacts/documents/shared/abc%20123`,
    );
    expect(API_PATHS.TASKS_PAGE).toBe(`${API_BASE}/tasks/page`);
    expect(API_PATHS.TASK_DETAIL(7)).toBe(`${API_BASE}/tasks/7`);
    expect(API_PATHS.TASK_STOP(7)).toBe(`${API_BASE}/tasks/7/stop`);
    expect(API_PATHS.TASK_AUTOMATION_PAGE).toBe(
      `${API_BASE}/task-automations/page`,
    );
    expect(API_PATHS.TASK_AUTOMATION_LOGS(9)).toBe(
      `${API_BASE}/task-automations/9/logs`,
    );
  });

  it('builds work item endpoints', () => {
    expect(API_PATHS.SUPER_AGENT_WORK_ITEM_PAGE(7)).toBe(
      `${API_BASE}/super-agents/7/work-items/page`,
    );
    expect(API_PATHS.SUPER_AGENT_WORK_ITEM_DETAIL(7, 9)).toBe(
      `${API_BASE}/super-agents/7/work-items/9`,
    );
    expect(API_PATHS.SUPER_AGENT_WORK_ITEM_TIMELINE(7, 9)).toBe(
      `${API_BASE}/super-agents/7/work-items/9/timeline`,
    );
    expect(API_PATHS.SUPER_AGENT_WORK_ITEM_RETRY(7, 9)).toBe(
      `${API_BASE}/super-agents/7/work-items/9/retry`,
    );
    expect(API_PATHS.SUPER_AGENT_WORK_ITEM_CANCEL(7, 9)).toBe(
      `${API_BASE}/super-agents/7/work-items/9/cancel`,
    );
    expect(API_PATHS.SUPER_AGENT_WORK_ITEM_CONFIRM(7, 9)).toBe(
      `${API_BASE}/super-agents/7/work-items/9/confirm`,
    );
  });

  it('keeps session types and work item status sets aligned', () => {
    expect(SESSION_TYPE.GROUP_ROUTER).toBe('GROUP_ROUTER');
    expect(SESSION_TYPE.PROJECT_ROUTER).toBe('PROJECT_ROUTER');
    expect(WORK_ITEM_RETRYABLE_STATUSES.has('FAILED')).toBe(true);
    expect(WORK_ITEM_RETRYABLE_STATUSES.has('RUNNING')).toBe(false);
    expect(WORK_ITEM_CANCELLABLE_STATUSES.has('RUNNING')).toBe(true);
    expect(WORK_ITEM_CANCELLABLE_STATUSES.has('COMPLETED')).toBe(false);
  });
});
