import { history } from '@umijs/max';
import { App as AntApp, Button } from 'antd';
import { useEffect, useRef } from 'react';
import type { ApprovalTarget } from '@/contexts/ApprovalViewContext';
import { useApprovalView } from '@/contexts/ApprovalViewContext';
import { useImStream } from '@/pages/workspace/chat/ImStreamProvider';

function targetOf(payload: any): ApprovalTarget | null {
  if (payload?.targetType === 'CONVERSATION' && payload.targetId) {
    return { type: 'CONVERSATION', id: Number(payload.targetId) };
  }
  if (payload?.targetType === 'SESSION' && payload.targetId) {
    return { type: 'SESSION', id: Number(payload.targetId) };
  }
  if (payload?.sessionId) {
    return { type: 'SESSION', id: Number(payload.sessionId) };
  }
  return null;
}

function sameTarget(left: ApprovalTarget | null, right: ApprovalTarget | null) {
  return Boolean(
    left && right && left.type === right.type && left.id === right.id,
  );
}

/** App-wide approval toast: it only navigates; decisions stay inside the chat. */
export function GlobalApprovalNotifier() {
  const { notification } = AntApp.useApp();
  const { event } = useImStream();
  const { view } = useApprovalView() ?? { view: null };
  const viewRef = useRef(view);
  viewRef.current = view;
  const shown = useRef(new Set<string>());

  useEffect(() => {
    if (!event || event.type !== 'approval_changed') return;
    const payload: any = event.data || {};
    const approvalId = String(payload.resourceId || '');
    if (!approvalId) return;
    const key = `approval-${approvalId}`;

    if (payload.resourceStatus !== 'PENDING') {
      notification.destroy(key);
      shown.current.delete(approvalId);
      return;
    }
    const target = targetOf(payload);
    if (!target) return;
    const inTargetSession =
      viewRef.current?.type === 'SESSION' &&
      payload.sessionId != null &&
      viewRef.current.id === Number(payload.sessionId);
    if (inTargetSession || sameTarget(viewRef.current, target)) return;
    if (shown.current.has(approvalId)) return;
    shown.current.add(approvalId);

    const label =
      payload.source === 'DESKTOP' ? 'Desktop approval' : 'Approval required';
    const targetLabel =
      target.type === 'CONVERSATION' ? 'conversation' : 'session';
    notification.info({
      key,
      message: label,
      description: `Please handle it in the ${targetLabel}.`,
      duration: 0,
      btn: (
        <Button
          size="small"
          type="primary"
          onClick={() => {
            notification.destroy(key);
            if (target.type === 'CONVERSATION') {
              history.push(`/workspace?tab=chat&conversationId=${target.id}`);
            } else {
              history.push(`/chat/${target.id}`);
            }
          }}
        >
          Open
        </Button>
      ),
    });
  }, [event, notification]);

  return null;
}
