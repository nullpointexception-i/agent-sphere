import { App, Button, Empty, Space, Tag, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { TIMING } from '@/constants/timing';
import { agentApi } from '@/services/agentSphere/api';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { useOptionalImStream } from '../chat/ImStreamProvider';
import { tw } from '../i18n';

interface DesktopApprovalRow {
  approvalId: string;
  runId: number;
  toolCallsJson: string;
  expiresAt?: string;
  status: string;
}

interface ParsedCall {
  callId: string;
  toolName?: string;
  displayName?: string;
  arguments?: string;
  app?: { name?: string; path?: string };
}

function parseCall(json: string): ParsedCall {
  try {
    const rows = JSON.parse(json) as ParsedCall[];
    return rows[0] ?? { callId: 'local' };
  } catch {
    return { callId: 'local' };
  }
}

/** Desktop approvals, read from the unified backend approval table. */
export function LocalApprovalList() {
  const { message } = App.useApp();
  const [items, setItems] = useState<DesktopApprovalRow[]>([]);
  const [loading, setLoading] = useState(false);
  const stream = useOptionalImStream();

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await agentApi.approvals.list({
        status: 'PENDING',
        source: 'DESKTOP',
      });
      setItems(Array.isArray(rows) ? rows : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const bridge = getDesktopBridge();
    const off = bridge?.approvals.onRequest(() => {
      void reload();
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reload();
    }, TIMING.APPROVAL_INBOX_POLL_MS);
    return () => {
      off?.();
      window.clearInterval(timer);
    };
  }, [reload]);

  // Server push over the workspace user stream; the 10s poll stays as a fallback.
  useEffect(() => {
    if (stream?.event?.type === 'approval_changed') {
      void reload();
    }
  }, [stream?.event?.nonce, stream?.event?.type, reload]);

  const respond = async (item: DesktopApprovalRow, decision: string) => {
    const call = parseCall(item.toolCallsJson);
    const status = decision === 'DENY' ? 'DENIED' : 'APPROVED';
    try {
      await agentApi.approvals.decide(
        item.approvalId,
        JSON.stringify([{ callId: call.callId, decision }]),
        status,
      );
      message.success(tw('approval.submitted', 'Approval submitted'));
      await reload();
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : String(reason));
    }
  };

  if (items.length === 0) {
    return (
      <Empty
        description={tw('approval.localEmpty', 'No local approvals')}
        image={Empty.PRESENTED_IMAGE_SIMPLE}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Button type="text" size="small" loading={loading} onClick={() => void reload()}>
        {tw('common.refresh', 'Refresh')}
      </Button>
      {items.map((item) => {
        const call = parseCall(item.toolCallsJson);
        const appName = call.app?.name || call.displayName || call.toolName;
        return (
          <div
            key={item.approvalId}
            style={{
              border: '1px solid #e5e7eb',
              borderRadius: 10,
              padding: 14,
              background: '#fff',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <Typography.Text strong>
                {appName || tw('approval.localTitle', 'Local approval')}
              </Typography.Text>
              <Tag color="geekblue">DESKTOP</Tag>
              <Tag>#{item.runId}</Tag>
            </div>
            <Typography.Paragraph
              type="secondary"
              style={{ fontSize: 12, marginBottom: 10 }}
            >
              {call.arguments || call.toolName || item.toolCallsJson}
            </Typography.Paragraph>
            <Space wrap>
              <Button
                size="small"
                type="primary"
                onClick={() => void respond(item, 'ALLOW_ONCE')}
              >
                {tw('approval.once', 'Allow once')}
              </Button>
              <Button
                size="small"
                onClick={() => void respond(item, 'ALLOW_SESSION')}
              >
                {tw('approval.session', 'Allow for this session')}
              </Button>
              <Button
                size="small"
                type="primary"
                ghost
                onClick={() => void respond(item, 'ALLOW_ALWAYS')}
              >
                {tw('approval.always', 'Always allow')}
              </Button>
              <Button
                size="small"
                danger
                onClick={() => void respond(item, 'DENY')}
              >
                {tw('approval.deny', 'Do not allow')}
              </Button>
            </Space>
          </div>
        );
      })}
    </div>
  );
}
