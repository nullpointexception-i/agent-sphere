import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button } from 'antd';
import { useEffect, useRef } from 'react';
import {
  APPROVAL_SOURCE,
  APPROVAL_STATUS,
  APPROVAL_TARGET,
} from '@/constants/approval';
import type { ApprovalTarget } from '@/contexts/ApprovalViewContext';
import { useApprovalView } from '@/contexts/ApprovalViewContext';
import { useImStream } from '@/pages/workspace/chat/ImStreamProvider';

function targetOf(payload: any): ApprovalTarget | null {
  if (
    payload?.targetType === APPROVAL_TARGET.CONVERSATION &&
    payload.targetId
  ) {
    return { type: APPROVAL_TARGET.CONVERSATION, id: Number(payload.targetId) };
  }
  if (payload?.targetType === APPROVAL_TARGET.SESSION && payload.targetId) {
    return { type: APPROVAL_TARGET.SESSION, id: Number(payload.targetId) };
  }
  if (payload?.sessionId) {
    return { type: APPROVAL_TARGET.SESSION, id: Number(payload.sessionId) };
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
  const intl = useIntl();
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

    if (payload.resourceStatus !== APPROVAL_STATUS.PENDING) {
      notification.destroy(key);
      shown.current.delete(approvalId);
      return;
    }
    const target = targetOf(payload);
    if (!target) return;
    const inTargetSession =
      viewRef.current?.type === APPROVAL_TARGET.SESSION &&
      payload.sessionId != null &&
      viewRef.current.id === Number(payload.sessionId);
    if (inTargetSession || sameTarget(viewRef.current, target)) return;
    if (shown.current.has(approvalId)) return;
    shown.current.add(approvalId);

    const label =
      payload.source === APPROVAL_SOURCE.DESKTOP
        ? intl.formatMessage({
            id: 'pages.chat.toolApproval.desktopTitle',
            defaultMessage: 'Desktop approval',
          })
        : intl.formatMessage({
            id: 'pages.chat.toolApproval.title',
            defaultMessage: 'Approval required',
          });
    const targetLabel =
      target.type === APPROVAL_TARGET.CONVERSATION
        ? intl.formatMessage({
            id: 'pages.chat.toolApproval.targetConversation',
            defaultMessage: 'conversation',
          })
        : intl.formatMessage({
            id: 'pages.chat.toolApproval.targetSession',
            defaultMessage: 'session',
          });
    notification.info({
      key,
      message: label,
      description: intl.formatMessage(
        {
          id: 'pages.chat.toolApproval.handleIn',
          defaultMessage: 'Please handle it in the {target}.',
        },
        { target: targetLabel },
      ),
      duration: 0,
      btn: (
        <Button
          size="small"
          type="primary"
          onClick={() => {
            notification.destroy(key);
            if (target.type === APPROVAL_TARGET.CONVERSATION) {
              history.push(`/workspace?tab=chat&conversationId=${target.id}`);
            } else {
              history.push(`/chat/${target.id}`);
            }
          }}
        >
          {intl.formatMessage({
            id: 'pages.chat.toolApproval.open',
            defaultMessage: 'Open',
          })}
        </Button>
      ),
    });
  }, [event, intl, notification]);

  return null;
}
