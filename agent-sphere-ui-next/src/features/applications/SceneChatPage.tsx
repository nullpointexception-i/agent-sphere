import { useLocation, useParams } from '@umijs/max';
import { useMemo } from 'react';
import type { WorkspaceTabDescriptor } from '@/features/workspace';
import { parsePositiveInt } from '@/utils/number';
import { SceneChatContent } from './SceneChatContent';
import {
  AppsWorkspaceRoot,
  AppsWorkspaceShell,
  useAppsRouteTab,
} from './AppsWorkspace';
import {
  type AppsDetailTarget,
  appsDetailTargetFromTab,
  resolveAppsSceneRouteTab,
} from './appsWorkspaceAdapter';
import './apps.css';

function SceneChatRouteWorkspace({
  descriptor,
  target,
  fallback,
}: {
  descriptor?: WorkspaceTabDescriptor;
  target?: AppsDetailTarget;
  fallback: React.ReactNode;
}) {
  useAppsRouteTab(descriptor);
  return (
    <AppsWorkspaceShell
      routeDescriptor={descriptor}
      routeTarget={target}
      indexContent={fallback}
    />
  );
}

export function SceneChatPage() {
  const params = useParams<{ appKey?: string; sceneId?: string }>();
  const location = useLocation();
  const descriptor = useMemo(
    () =>
      resolveAppsSceneRouteTab(
        params.appKey,
        params.sceneId,
        location.search,
      ),
    [params.appKey, params.sceneId, location.search],
  );
  const target = useMemo(
    () => (descriptor ? appsDetailTargetFromTab(descriptor) : undefined),
    [descriptor],
  );
  const appKey = params.appKey || '';
  const sceneId = parsePositiveInt(params.sceneId);
  const sessionId = parsePositiveInt(
    new URLSearchParams(location.search || '').get('sessionId'),
  );

  return (
    <AppsWorkspaceRoot>
      <SceneChatRouteWorkspace
        descriptor={descriptor}
        target={target}
        fallback={
          <SceneChatContent
            appKey={appKey}
            sceneId={sceneId}
            sessionId={sessionId}
          />
        }
      />
    </AppsWorkspaceRoot>
  );
}
