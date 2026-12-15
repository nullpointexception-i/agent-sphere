import { TASK_AUTOMATION_LOG_STATUS_CODE } from '@/constants/status';
import type { TaskAutomationLog } from '@/services/agentSphere/taskAutomation';

export type AutomationLogResultKind = 'text' | 'error' | 'running' | 'empty';

export interface AutomationLogResultView {
  kind: AutomationLogResultKind;
  text: string;
  error: string;
}

export function logInputMessage(log: TaskAutomationLog): string {
  return log.input?.message?.trim() ?? '';
}

export function logResultView(log: TaskAutomationLog): AutomationLogResultView {
  const result = log.resultText?.trim() ?? '';
  const error = log.errorMessage?.trim() ?? '';
  if (result) {
    return { kind: 'text', text: result, error };
  }
  if (error) {
    return { kind: 'error', text: error, error };
  }
  if (log.status === TASK_AUTOMATION_LOG_STATUS_CODE.TRIGGERED) {
    return { kind: 'running', text: '', error: '' };
  }
  return { kind: 'empty', text: '', error: '' };
}
