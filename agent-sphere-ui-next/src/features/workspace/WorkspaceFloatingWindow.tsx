import { ConfigProvider } from 'antd';
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import { createPortal } from 'react-dom';
import type {
  FloatingWindowBounds,
  FloatingWindowResizeDirection,
  WorkspaceFloatingWindow as WorkspaceFloatingWindowModel,
} from './types';
import { useWorkspace } from './WorkspaceProvider';
import {
  FLOATING_WINDOW_RESIZE_DIRECTIONS,
  FLOATING_WINDOW_Z_INDEX_BASE,
} from './workspaceConstants';
import {
  isResizeDirection,
  resizeWindowBoundsByDelta,
  windowDisplayBounds,
} from './workspaceModel';
import { openWorkspacePopout } from './workspacePopout';

export interface WorkspaceFloatingLabels {
  minimize?: string;
  maximize?: string;
  restore?: string;
  dockBack?: string;
  closeWindow?: string;
  popOut?: string;
  minimizedBar?: string;
  restoreWindow?: string;
}

const DEFAULT_LABELS = {
  minimize: 'Minimize',
  maximize: 'Maximize',
  restore: 'Restore',
  dockBack: 'Dock back to tabs',
  closeWindow: 'Close window',
  popOut: 'Open in separate window',
  minimizedBar: 'Minimized windows',
  restoreWindow: 'Restore window',
} as const;

function scheduleFrame(callback: () => void): number {
  if (
    typeof window !== 'undefined' &&
    typeof window.requestAnimationFrame === 'function'
  ) {
    return window.requestAnimationFrame(() => callback());
  }
  return window.setTimeout(callback, 16);
}

function cancelScheduledFrame(id: number): void {
  if (
    typeof window !== 'undefined' &&
    typeof window.cancelAnimationFrame === 'function'
  ) {
    window.cancelAnimationFrame(id);
    return;
  }
  window.clearTimeout(id);
}

export interface WorkspaceFloatingWindowProps {
  window: WorkspaceFloatingWindowModel;
  labels?: WorkspaceFloatingLabels;
  className?: string;
  onClose?: () => void;
  onDockBack?: () => void;
  onPopOut?: () => void;
  children: ReactNode;
}

export function WorkspaceFloatingWindow({
  window: floatingWindow,
  labels: labelsProp,
  className,
  onClose,
  onDockBack,
  onPopOut,
  children,
}: WorkspaceFloatingWindowProps) {
  const workspace = useWorkspace();
  const {
    viewport,
    focusedSurface,
    focusWindow,
    moveWindow,
    resizeWindow,
    minimizeWindow,
    toggleMaximizeWindow,
    dockWindow,
    closeWindow,
    isWindowDimmed,
    isPointInTabStrip,
  } = workspace;
  const labels = { ...DEFAULT_LABELS, ...labelsProp };
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const cleanupRef = useRef<(() => void) | undefined>(undefined);
  const windowRef = useRef(floatingWindow);
  windowRef.current = floatingWindow;
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const getPopupContainer = useCallback(
    () => bodyRef.current ?? document.body,
    [],
  );

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
    };
  }, []);

  const displayBounds = workspace.compact
    ? { x: 0, y: 0, width: viewport.width, height: viewport.height }
    : windowDisplayBounds(floatingWindow, viewport);
  const focused = focusedSurface === `floating:${floatingWindow.id}`;
  const dimmed = isWindowDimmed(floatingWindow.id);

  const popOutWindow = (): boolean => {
    const current = windowRef.current;
    const opened = openWorkspacePopout({
      kind: current.kind,
      title: current.title,
      payload: current.payload,
      bounds: {
        width: current.bounds.width,
        height: current.bounds.height,
      },
    });
    if (!opened) return false;
    cleanupRef.current?.();
    cleanupRef.current = undefined;
    if (onPopOut) onPopOut();
    else closeWindow(current.id);
    return true;
  };

  const startTitlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (workspace.compact) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button')) return;
    if (windowRef.current.maximized) return;
    event.preventDefault();
    cleanupRef.current?.();
    const startBounds = windowRef.current.bounds;
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    const windowId = floatingWindow.id;
    const handleMove = (moveEvent: PointerEvent) => {
      if (
        moveEvent.clientX <= 1 ||
        moveEvent.clientY <= 1 ||
        moveEvent.clientX >= window.innerWidth - 1 ||
        moveEvent.clientY >= window.innerHeight - 1
      ) {
        if (popOutWindow()) return;
      }
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) === 0) return;
      moved = true;
      moveWindow(windowId, startBounds.x + dx, startBounds.y + dy);
    };
    const handleUp = (upEvent: PointerEvent) => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
      if (isPointInTabStrip(upEvent.clientX, upEvent.clientY)) {
        dockWindow(windowId);
      }
    };
    const handleCancel = () => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    cleanupRef.current = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
    };
  };

  const startResize = useCallback(
    (
      event: ReactPointerEvent<HTMLDivElement>,
      direction: FloatingWindowResizeDirection,
    ) => {
      if (event.button !== 0) return;
      if (workspace.compact) return;
      if (windowRef.current.maximized) return;
      event.preventDefault();
      event.stopPropagation();
      cleanupRef.current?.();
      const windowId = floatingWindow.id;
      const startBounds = windowRef.current.bounds;
      const startX = event.clientX;
      const startY = event.clientY;
      let latestBounds: FloatingWindowBounds | null = null;
      let frameId: number | null = null;
      const flush = () => {
        frameId = null;
        if (!latestBounds) return;
        resizeWindow(windowId, latestBounds);
        latestBounds = null;
      };
      const handleMove = (moveEvent: PointerEvent) => {
        const bounds = resizeWindowBoundsByDelta(
          startBounds,
          direction,
          moveEvent.clientX - startX,
          moveEvent.clientY - startY,
          viewportRef.current,
        );
        latestBounds = bounds;
        if (frameId == null) {
          frameId = scheduleFrame(flush);
        }
      };
      const finish = () => {
        cleanupRef.current?.();
        cleanupRef.current = undefined;
        if (frameId != null) {
          cancelScheduledFrame(frameId);
          frameId = null;
        }
        if (latestBounds) {
          resizeWindow(windowId, latestBounds);
          latestBounds = null;
        }
      };
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      cleanupRef.current = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
      };
    },
    [floatingWindow.id, resizeWindow, workspace.compact],
  );

  const handleTitleDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (workspace.compact) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button')) return;
    toggleMaximizeWindow(floatingWindow.id);
  };

  const classNames = [
    'workspace-floating-window',
    focused ? 'is-focused' : '',
    floatingWindow.minimized ? 'is-minimized' : '',
    floatingWindow.maximized ? 'is-maximized' : '',
    dimmed ? 'is-dimmed' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classNames}
      data-window-id={floatingWindow.id}
      data-tab-id={floatingWindow.tabId}
      role="dialog"
      aria-label={floatingWindow.title}
      style={{
        left: displayBounds.x,
        top: displayBounds.y,
        width: displayBounds.width,
        height: displayBounds.height,
        zIndex: floatingWindow.zIndex,
      }}
      onPointerDown={() => focusWindow(floatingWindow.id)}
    >
      <div
        className="workspace-floating-window__titlebar"
        onPointerDown={startTitlePointerDown}
        onDoubleClick={handleTitleDoubleClick}
      >
        <span
          className="workspace-floating-window__title"
          title={floatingWindow.title}
        >
          {floatingWindow.title}
        </span>
        <div className="workspace-floating-window__actions">
          <button
            type="button"
            className="workspace-floating-window__action"
            aria-label={labels.popOut}
            title={labels.popOut}
            onClick={(event) => {
              event.stopPropagation();
              popOutWindow();
            }}
          >
            <span aria-hidden="true">↗</span>
          </button>
          <button
            type="button"
            className="workspace-floating-window__action"
            aria-label={labels.minimize}
            title={labels.minimize}
            onClick={(event) => {
              event.stopPropagation();
              minimizeWindow(floatingWindow.id);
            }}
          >
            <span aria-hidden="true">–</span>
          </button>
          <button
            type="button"
            className="workspace-floating-window__action"
            aria-label={
              floatingWindow.maximized ? labels.restore : labels.maximize
            }
            title={floatingWindow.maximized ? labels.restore : labels.maximize}
            onClick={(event) => {
              event.stopPropagation();
              toggleMaximizeWindow(floatingWindow.id);
            }}
          >
            <span aria-hidden="true">
              {floatingWindow.maximized ? '❐' : '▢'}
            </span>
          </button>
          <button
            type="button"
            className="workspace-floating-window__action"
            aria-label={labels.dockBack}
            title={labels.dockBack}
            onClick={(event) => {
              event.stopPropagation();
              if (onDockBack) onDockBack();
              else dockWindow(floatingWindow.id);
            }}
          >
            <span aria-hidden="true">⇱</span>
          </button>
          <button
            type="button"
            className="workspace-floating-window__action is-close"
            aria-label={labels.closeWindow}
            title={labels.closeWindow}
            onClick={(event) => {
              event.stopPropagation();
              if (onClose) onClose();
              else closeWindow(floatingWindow.id);
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </div>
      <div ref={bodyRef} className="workspace-floating-window__body">
        <ConfigProvider getPopupContainer={getPopupContainer}>
          {children}
        </ConfigProvider>
      </div>
      {FLOATING_WINDOW_RESIZE_DIRECTIONS.map((direction) => (
        <div
          key={direction}
          className={`workspace-floating-window__resize-handle is-${direction}`}
          data-dir={direction}
          onPointerDown={(event) => {
            if (!isResizeDirection(direction)) return;
            startResize(event, direction);
          }}
        />
      ))}
    </div>
  );
}

export interface WorkspaceFloatingLayerProps {
  renderContent: (window: WorkspaceFloatingWindowModel) => ReactNode;
  labels?: WorkspaceFloatingLabels;
  className?: string;
  onCloseWindow?: (window: WorkspaceFloatingWindowModel) => void;
  onDockWindow?: (window: WorkspaceFloatingWindowModel) => void;
  onPopOutWindow?: (window: WorkspaceFloatingWindowModel) => void;
}

export function WorkspaceMinimizedBar({
  labels: labelsProp,
}: {
  labels?: WorkspaceFloatingLabels;
} = {}) {
  const workspace = useWorkspace();
  const labels = { ...DEFAULT_LABELS, ...labelsProp };
  const minimized = workspace.floatingWindows.filter(
    (window) => window.minimized,
  );
  if (!minimized.length) return null;
  return (
    <section
      className="workspace-minimized-bar"
      aria-label={labels.minimizedBar}
      style={{ zIndex: FLOATING_WINDOW_Z_INDEX_BASE + 50 }}
    >
      <span className="workspace-minimized-bar__label">
        {labels.minimizedBar}
      </span>
      {minimized.map((window) => (
        <button
          key={window.id}
          type="button"
          className="workspace-minimized-bar__item"
          data-window-id={window.id}
          title={window.title}
          aria-label={`${labels.restoreWindow} ${window.title}`}
          onClick={() => workspace.restoreWindow(window.id)}
        >
          <span aria-hidden="true">▣</span>
          <span className="workspace-minimized-bar__title">{window.title}</span>
        </button>
      ))}
    </section>
  );
}

export function WorkspaceFloatingLayer({
  renderContent,
  labels,
  className,
  onCloseWindow,
  onDockWindow,
  onPopOutWindow,
}: WorkspaceFloatingLayerProps) {
  const workspace = useWorkspace();
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className={`workspace-floating-layer${workspace.compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`}
    >
      {workspace.floatingWindows
        .filter((window) => !window.minimized)
        .map((window) => (
          <WorkspaceFloatingWindow
            key={window.id}
            window={window}
            labels={labels}
            onClose={onCloseWindow ? () => onCloseWindow(window) : undefined}
            onDockBack={onDockWindow ? () => onDockWindow(window) : undefined}
            onPopOut={onPopOutWindow ? () => onPopOutWindow(window) : undefined}
          >
            {renderContent(window)}
          </WorkspaceFloatingWindow>
        ))}
      <WorkspaceMinimizedBar labels={labels} />
    </div>,
    document.body,
  );
}
