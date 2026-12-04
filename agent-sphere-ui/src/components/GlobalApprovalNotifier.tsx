import { getIntl, history } from '@umijs/max';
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

/**
 * This notifier mounts above the route tree, outside Umi's IntlProvider.
 * `getIntl()` reads the locale singleton, so it works without React context
 * (same pattern as the `tw` helper).
 */
function tr(
  id: string,
  defaultMessage: string,
  values?: Record<string, string | number>,
) {
  return getIntl().formatMessage({ id, defaultMessage }, values);
}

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
        ? tr('pages.chat.toolApproval.desktopTitle', 'Desktop approval')
        : tr('pages.chat.toolApproval.title', 'Approval required');
    const targetLabel =
      target.type === APPROVAL_TARGET.CONVERSATION
        ? tr('pages.chat.toolApproval.targetConversation', 'conversation')
        : tr('pages.chat.toolApproval.targetSession', 'session');
    notification.info({
      key,
      message: label,
      description: tr(
        'pages.chat.toolApproval.handleIn',
        'Please handle it in the {target}.',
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
          {tr('pages.chat.toolApproval.open', 'Open')}
        </Button>
      ),
    });
  }, [event, notification]);

  return null;
}
