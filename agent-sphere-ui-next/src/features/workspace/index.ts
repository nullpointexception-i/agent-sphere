import './workspace.css';
import type { WorkspaceFloatingWindow as WorkspaceFloatingWindowType } from './types';
import {
  WorkspaceFloatingLayer,
  WorkspaceFloatingWindow as WorkspaceFloatingWindowComponent,
  WorkspaceMinimizedBar,
} from './WorkspaceFloatingWindow';

export type {
  FloatingWindowBounds,
  FloatingWindowResizeDirection,
  RightWorkspaceMode,
  WorkspaceFocus,
  WorkspaceTabDescriptor,
  WorkspaceTabKind,
  WorkspaceViewport,
  WorkspaceWindowOverlap,
} from './types';
export {
  useOptionalWorkspace,
  useWorkspace,
  type WorkspaceContextValue,
  WorkspaceProvider,
  type WorkspaceProviderProps,
} from './WorkspaceProvider';
export {
  WorkspaceTabStrip,
  type WorkspaceTabStripLabels,
  type WorkspaceTabStripProps,
} from './WorkspaceTabStrip';
export * from './workspaceConstants';
export * from './workspaceModel';
export * from './workspaceStorage';
export { WorkspaceFloatingLayer, WorkspaceMinimizedBar };
export const WorkspaceFloatingWindow = WorkspaceFloatingWindowComponent;
export type WorkspaceFloatingWindow = WorkspaceFloatingWindowType;
export type {
  WorkspaceFloatingLabels,
  WorkspaceFloatingLayerProps,
  WorkspaceFloatingWindowProps,
} from './WorkspaceFloatingWindow';
export {
  useWorkspaceRightWorkspace,
  WorkspaceRightWorkspaceSurface,
  type WorkspaceRightWorkspaceSurfaceProps,
} from './WorkspaceRightWorkspace';
