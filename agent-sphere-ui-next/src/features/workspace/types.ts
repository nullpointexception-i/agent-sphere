import type { ReactNode } from 'react';

export type WorkspaceTabKind =
  | 'session'
  | 'application'
  | 'app-scene'
  | 'collab-conversation'
  | 'collab-avatar'
  | 'collab-training'
  | (string & {});

export interface WorkspaceTabDescriptor {
  id: string;
  kind: WorkspaceTabKind;
  title: string;
  icon?: ReactNode;
  payload: Record<string, unknown>;
  closable?: boolean;
  detachable?: boolean;
}

export interface FloatingWindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorkspaceFloatingWindow {
  id: string;
  tabId: string;
  kind: WorkspaceTabKind;
  title: string;
  payload: Record<string, unknown>;
  bounds: FloatingWindowBounds;
  restoredBounds?: FloatingWindowBounds;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
}

export type WorkspaceFocus = 'workspace' | `floating:${string}`;

export type RightWorkspaceMode = 'none' | 'observability' | 'desktop-browser';

export type FloatingWindowResizeDirection =
  'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export interface WorkspaceWindowOverlap {
  floatingWindowId: string;
  rightWorkspaceOverlapped: boolean;
}

export interface WorkspaceViewport {
  width: number;
  height: number;
}
