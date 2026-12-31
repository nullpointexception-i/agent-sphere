import {
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
} from 'react';
import { useWorkspace } from './WorkspaceProvider';

export function useWorkspaceRightWorkspace<
  T extends HTMLElement = HTMLDivElement,
>() {
  const workspace = useWorkspace();
  const ref = useRef<T | null>(null);
  const { registerRightWorkspace } = workspace;
  useEffect(() => {
    registerRightWorkspace(ref.current);
    return () => registerRightWorkspace(null);
  }, [registerRightWorkspace]);
  return {
    ref,
    isDimmed: workspace.isRightWorkspaceDimmed,
    hasOverlap: Object.values(workspace.overlapByWindow).some(Boolean),
    focusedSurface: workspace.focusedSurface,
    focusWorkspace: workspace.focusWorkspace,
  };
}

export interface WorkspaceRightWorkspaceSurfaceProps
  extends HTMLAttributes<HTMLDivElement> {
  dimClassName?: string;
}

export function WorkspaceRightWorkspaceSurface({
  className,
  dimClassName = 'is-dimmed',
  children,
  onPointerDownCapture,
  ...rest
}: WorkspaceRightWorkspaceSurfaceProps) {
  const { ref, isDimmed, focusWorkspace } =
    useWorkspaceRightWorkspace<HTMLDivElement>();
  const classNames = [
    'workspace-right-workspace',
    className ?? '',
    isDimmed ? dimClassName : '',
  ]
    .filter(Boolean)
    .join(' ');
  const handlePointerDownCapture = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    focusWorkspace();
    onPointerDownCapture?.(event);
  };
  return (
    <div
      ref={ref}
      className={classNames}
      data-dimmed={isDimmed ? 'true' : 'false'}
      onPointerDownCapture={handlePointerDownCapture}
      {...rest}
    >
      {children}
    </div>
  );
}
