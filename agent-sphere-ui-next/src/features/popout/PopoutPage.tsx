import { getIntl } from '@umijs/max';
import { Button } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BrandMark } from '@/components/ui/BrandMark';
import { AppDetailPage } from '@/features/applications/AppDetailPage';
import { SceneChatContent } from '@/features/applications/SceneChatContent';
import { PopoutSessionView } from '@/features/chat/components/PopoutSessionView';
import { AvatarDetailTab } from '@/features/collab/AvatarWorkspace';
import { CollabWorkspaceRoot } from '@/features/collab/CollabWorkspace';
import { ConversationDetailPane } from '@/features/collab/ConversationDetailPane';
import { TrainingTabContent } from '@/features/collab/TrainingTabContent';
import { readWorkspacePopoutTarget } from '@/features/workspace/workspacePopout';
import { parsePositiveInt } from '@/utils/number';
import { isDesktop } from '@/utils/runtimeEnv';
import './popout.css';

function positiveNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
  return parsePositiveInt(typeof value === 'string' ? value : undefined);
}

function readPopoutTarget(): {
  kind: string;
  title: string;
  payload: Record<string, unknown>;
} {
  if (typeof window === 'undefined') {
    return { kind: '', title: '', payload: {} };
  }
  const match = window.location.pathname.match(/^\/popout\/([^/]+)\/?$/);
  if (match?.[1]) {
    const stored = readWorkspacePopoutTarget(decodeURIComponent(match[1]));
    if (stored) {
      return {
        kind: stored.kind || '',
        title: stored.title || '',
        payload: stored.payload ?? {},
      };
    }
  }
  const search = new URLSearchParams(window.location.search || '');
  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(search.get('payload') || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = {};
  }
  return {
    kind: search.get('kind') || '',
    title: search.get('title') || '',
    payload,
  };
}

function PopoutContent({
  kind,
  payload,
}: {
  kind: string;
  payload: Record<string, unknown>;
}) {
  if (kind === 'session') {
    const sessionId = positiveNumber(
      payload.sessionId ?? payload.id ?? payload.tabId,
    );
    if (!sessionId) {
      return <PopoutEmpty />;
    }
    return <PopoutSessionView sessionId={sessionId} />;
  }
  if (kind === 'application') {
    return (
      <AppDetailPage
        appKey={typeof payload.appKey === 'string' ? payload.appKey : undefined}
        appId={positiveNumber(payload.appId)}
        sceneKey={
          typeof payload.sceneKey === 'string' ? payload.sceneKey : undefined
        }
        sceneId={positiveNumber(payload.sceneId)}
        projectId={positiveNumber(payload.projectId)}
        requirementId={positiveNumber(payload.requirementId)}
        variant="floating"
      />
    );
  }
  if (kind === 'app-scene') {
    const appKey = typeof payload.appKey === 'string' ? payload.appKey : '';
    const sceneId = positiveNumber(payload.sceneId);
    if (!appKey || !sceneId) return <PopoutEmpty />;
    return (
      <SceneChatContent
        appKey={appKey}
        sceneId={sceneId}
        sessionId={positiveNumber(payload.sessionId)}
        variant="floating"
      />
    );
  }
  if (kind === 'collab-conversation') {
    const conversationId = positiveNumber(payload.conversationId ?? payload.id);
    if (!conversationId) return <PopoutEmpty />;
    return (
      <CollabWorkspaceRoot>
        <ConversationDetailPane conversationId={conversationId} />
      </CollabWorkspaceRoot>
    );
  }
  if (kind === 'collab-avatar') {
    const agentId = positiveNumber(payload.agentId);
    if (!agentId) return <PopoutEmpty />;
    return <AvatarDetailTab agentId={agentId} variant="floating" />;
  }
  if (kind === 'collab-training') {
    const agentId = positiveNumber(payload.agentId);
    if (!agentId) return <PopoutEmpty />;
    return (
      <TrainingTabContent
        agentId={agentId}
        variant="floating"
        onExit={() => window.close()}
      />
    );
  }
  return <PopoutEmpty />;
}

function PopoutEmpty() {
  return (
    <div className="popout-empty">
      <p>无法打开该独立窗口</p>
      <Button onClick={() => window.close()}>关闭窗口</Button>
    </div>
  );
}

export default function PopoutPage() {
  const target = useMemo(readPopoutTarget, []);
  const [ready, setReady] = useState(false);
  const desktop = isDesktop();
  const desktopPlatform =
    typeof window === 'undefined' ? '' : window.__AS_RUNTIME__?.platform || '';

  useEffect(() => {
    if (target.title) document.title = target.title;
    setReady(true);
  }, [target.title]);

  if (!ready) return null;
  const titleText = target.title || getIntl().formatMessage({ id: 'app.name' });

  return (
    <div
      className={`popout-page${desktop ? ' is-desktop' : ''}${
        desktopPlatform ? ` desktop-platform-${desktopPlatform}` : ''
      }`}
    >
      {desktop ? (
        <div className="popout-titlebar">
          <BrandMark size={20} className="popout-titlebar-mark" />
          <span className="popout-titlebar-title" title={titleText}>
            {titleText}
          </span>
        </div>
      ) : null}
      <div className="popout-content">
        <PopoutContent kind={target.kind} payload={target.payload} />
      </div>
    </div>
  );
}
