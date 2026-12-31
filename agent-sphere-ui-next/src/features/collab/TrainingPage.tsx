import { history, useParams } from '@umijs/max';
import { useMemo } from 'react';
import { ROUTES } from '@/constants/routes';
import { parsePositiveInt } from '@/utils/number';
import { AvatarWorkspaceSidePanel } from './AvatarWorkspace';
import {
  CollabRoutePageShell,
  CollabWorkspaceRoot,
  useCollabRouteTab,
} from './CollabWorkspace';
import {
  buildCollabTrainingTab,
  COLLAB_WORKSPACE_TAB_KIND,
  collabDetailTargetFromTab,
} from './collabWorkspaceAdapter';
import { TrainingTabContent } from './TrainingTabContent';
import './collab.css';

function TrainingRouteWorkspace({ agentId }: { agentId?: number }) {
  const descriptor = useMemo(
    () => (agentId ? buildCollabTrainingTab(agentId) : undefined),
    [agentId],
  );
  const routeTarget = useMemo(
    () => (descriptor ? collabDetailTargetFromTab(descriptor) : undefined),
    [descriptor],
  );
  useCollabRouteTab(descriptor);

  return (
    <div className="page-surface collab-training-page">
      <CollabRoutePageShell
        descriptor={descriptor}
        routeTarget={routeTarget}
        acceptTab={(tab) => tab.kind === COLLAB_WORKSPACE_TAB_KIND.TRAINING}
        renderMain={(tab, workspace) => (
          <TrainingTabContent
            key={tab.id}
            agentId={agentId}
            onExit={() =>
              history.push(
                agentId ? ROUTES.COLLAB_AVATAR(agentId) : ROUTES.COLLAB,
              )
            }
            onTitleChange={(title) =>
              workspace.updateTab(tab.id, { title })
            }
          />
        )}
        renderRight={() => <AvatarWorkspaceSidePanel agentId={agentId} />}
      />
    </div>
  );
}

export function TrainingPage() {
  const params = useParams<{ agentId?: string }>();
  const agentId = parsePositiveInt(params.agentId);
  return (
    <CollabWorkspaceRoot>
      <TrainingRouteWorkspace agentId={agentId} />
    </CollabWorkspaceRoot>
  );
}

export default TrainingPage;
