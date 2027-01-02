import {
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { WorkingIndicator } from '@/components/ui/WorkingIndicator';
import type { WorkspaceFloatingWindow, WorkspaceTabDescriptor } from './types';
import { useWorkspace } from './WorkspaceProvider';
import { WORKSPACE_DRAG_THRESHOLD_PX } from './workspaceConstants';

export interface WorkspaceTabStripLabels {
  openInNewWindow?: string;
  openInSeparateWindow?: string;
  closeTab?: string;
  closeMenu?: string;
  tabStrip?: string;
}

export interface WorkspaceTabStripProps {
  tabs: WorkspaceTabDescriptor[];
  activeTabId?: string;
  workingTabIds?: string[];
  onActivate: (tab: WorkspaceTabDescriptor) => void;
  onCloseTab?: (tab: WorkspaceTabDescriptor) => void;
  onDetachTab?: (
    tab: WorkspaceTabDescriptor,
    window: WorkspaceFloatingWindow,
  ) => void;
  onPopOutTab?: (tab: WorkspaceTabDescriptor) => void;
  reorderable?: boolean;
  className?: string;
  ariaLabel?: string;
  labels?: WorkspaceTabStripLabels;
  emptyContent?: ReactNode;
}

interface ContextMenuState {
  tab: WorkspaceTabDescriptor;
  x: number;
  y: number;
}

function OpenInWindowIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 2.5h4.5V7" />
      <path d="M13.5 2.5 7.5 8.5" />
      <path d="M11.5 9v3.5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1H6" />
    </svg>
  );
}

interface DragState {
  tabId: string;
  pointerId: number;
  startX: number;
  startY: number;
  dragging: boolean;
}

export function WorkspaceTabStrip({
  tabs,
  activeTabId,
  workingTabIds,
  onActivate,
  onCloseTab,
  onDetachTab,
  onPopOutTab,
  reorderable = true,
  className,
  ariaLabel,
  labels,
  emptyContent,
}: WorkspaceTabStripProps) {
  const workspace = useWorkspace();
  const stripRef = useRef<HTMLDivElement | null>(null);
  const tabElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragStateRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const cleanupRef = useRef<(() => void) | undefined>(undefined);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    title: string;
    x: number;
    y: number;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  const onDetachRef = useRef(onDetachTab);
  onDetachRef.current = onDetachTab;
  const workingIds = useMemo(
    () => new Set(workingTabIds ?? []),
    [workingTabIds],
  );

  const { registerTabStripElement } = workspace;
  useEffect(() => {
    registerTabStripElement(stripRef.current);
    return () => registerTabStripElement(null);
  }, [registerTabStripElement]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (
        menuRef.current &&
        event.target instanceof Node &&
        menuRef.current.contains(event.target)
      ) {
        return;
      }
      setContextMenu(null);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu]);

  const detach = useCallback(
    (tab: WorkspaceTabDescriptor) => {
      if (tab.detachable === false) return;
      const window = workspace.detachTab(tab.id);
      if (window) onDetachRef.current?.(tab, window);
    },
    [workspace],
  );

  const finishDrag = useCallback(
    (clientX: number, clientY: number) => {
      const drag = dragStateRef.current;
      cleanupRef.current?.();
      cleanupRef.current = undefined;
      dragStateRef.current = null;
      setDraggingTabId(null);
      setDragGhost(null);
      if (!drag?.dragging) return;
      suppressClickRef.current = true;
      const tab = tabsRef.current.find((item) => item.id === drag.tabId);
      if (!tab) return;
      const strip = stripRef.current;
      const rect = strip?.getBoundingClientRect();
      const insideStrip =
        Boolean(rect) &&
        rect != null &&
        clientX >= rect.left &&
        clientX <= rect.left + rect.width &&
        clientY >= rect.top &&
        clientY <= rect.top + rect.height;
      if (!insideStrip) {
        detach(tab);
        return;
      }
      if (!reorderable) return;
      const elements = tabsRef.current.map((item) => ({
        id: item.id,
        element: tabElementsRef.current.get(item.id),
      }));
      let targetIndex = elements.length - 1;
      for (let index = 0; index < elements.length; index += 1) {
        const element = elements[index]?.element;
        if (!element) continue;
        const bounds = element.getBoundingClientRect();
        const center = bounds.left + bounds.width / 2;
        if (clientX < center) {
          targetIndex = index;
          break;
        }
      }
      workspace.reorderTab(drag.tabId, targetIndex);
    },
    [detach, reorderable, workspace],
  );

  const handleTabPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    tab: WorkspaceTabDescriptor,
  ) => {
    if (event.button !== 0) return;
    if (workspace.compact || tab.detachable === false) return;
    suppressClickRef.current = false;
    const startX = event.clientX;
    const startY = event.clientY;
    dragStateRef.current = {
      tabId: tab.id,
      pointerId: event.pointerId,
      startX,
      startY,
      dragging: false,
    };
    cleanupRef.current?.();
    const handleMove = (moveEvent: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || moveEvent.pointerId !== drag.pointerId) return;
      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;
      if (!drag.dragging) {
        if (Math.hypot(dx, dy) < WORKSPACE_DRAG_THRESHOLD_PX) return;
        drag.dragging = true;
        setDraggingTabId(drag.tabId);
      }
      setDragGhost({
        title: tab.title,
        x: moveEvent.clientX,
        y: moveEvent.clientY,
      });
    };
    const handleUp = (upEvent: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || upEvent.pointerId !== drag.pointerId) return;
      finishDrag(upEvent.clientX, upEvent.clientY);
    };
    const handleCancel = (cancelEvent: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || cancelEvent.pointerId !== drag.pointerId) return;
      cleanupRef.current?.();
      cleanupRef.current = undefined;
      dragStateRef.current = null;
      setDraggingTabId(null);
      setDragGhost(null);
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

  const openContextMenu = (
    event: ReactMouseEvent | KeyboardEvent<HTMLButtonElement>,
    tab: WorkspaceTabDescriptor,
  ) => {
    let x: number;
    let y: number;
    if ('clientX' in event && typeof event.clientX === 'number') {
      x = event.clientX;
      y = event.clientY;
    } else {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      x = rect.left;
      y = rect.bottom;
    }
    const maxX = Math.max(8, workspace.viewport.width - 200);
    const maxY = Math.max(8, workspace.viewport.height - 120);
    setContextMenu({
      tab,
      x: Math.min(Math.max(8, x), maxX),
      y: Math.min(Math.max(8, y), maxY),
    });
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    tab: WorkspaceTabDescriptor,
  ) => {
    if (
      event.key === 'ContextMenu' ||
      (event.shiftKey && event.key === 'F10')
    ) {
      event.preventDefault();
      openContextMenu(event, tab);
    }
  };

  const canDetachTab = (tab: WorkspaceTabDescriptor) =>
    !workspace.compact && tab.detachable !== false;
  const canCloseTab = (tab: WorkspaceTabDescriptor) =>
    Boolean(onCloseTab) && tab.closable !== false;
  const canPopOutTab = (tab: WorkspaceTabDescriptor) =>
    Boolean(onPopOutTab) && canDetachTab(tab);

  const openLabel = labels?.openInNewWindow ?? 'Open in new window';
  const popOutLabel = labels?.openInSeparateWindow ?? 'Open in separate window';
  const closeLabel = labels?.closeTab ?? 'Close';
  const closeMenuLabel = labels?.closeMenu ?? 'Close tab';

  return (
    <>
      <div
        ref={stripRef}
        className={`workspace-tab-strip${className ? ` ${className}` : ''}`}
        role="tablist"
        aria-label={ariaLabel ?? labels?.tabStrip}
      >
        {tabs.length === 0 ? emptyContent : null}
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          const dragging = draggingTabId === tab.id;
          const working = workingIds.has(tab.id);
          return (
            <div
              key={tab.id}
              ref={(element) => {
                if (element) tabElementsRef.current.set(tab.id, element);
                else tabElementsRef.current.delete(tab.id);
              }}
              className={`workspace-tab${active ? ' is-active' : ''}${dragging ? ' is-dragging' : ''}${working ? ' is-working' : ''}${canPopOutTab(tab) ? ' has-popout' : ''}`}
              data-tab-id={tab.id}
              data-tab-kind={tab.kind}
              onContextMenu={(event) => {
                event.preventDefault();
                openContextMenu(event, tab);
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                className="workspace-tab__main"
                title={tab.title}
                onPointerDown={(event) => handleTabPointerDown(event, tab)}
                onKeyDown={(event) => handleTabKeyDown(event, tab)}
                onClick={(event) => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    event.preventDefault();
                    return;
                  }
                  workspace.focusWorkspace();
                  onActivate(tab);
                }}
              >
                {working ? (
                  <WorkingIndicator className="workspace-tab__working" />
                ) : (
                  (tab.icon ?? <span className="workspace-tab__dot" />)
                )}
                <span className="workspace-tab__title">{tab.title}</span>
              </button>
              {canPopOutTab(tab) ? (
                <button
                  type="button"
                  className="workspace-tab__popout"
                  title={popOutLabel}
                  aria-label={popOutLabel}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    onPopOutTab?.(tab);
                  }}
                >
                  <OpenInWindowIcon />
                </button>
              ) : null}
              {canCloseTab(tab) ? (
                <button
                  type="button"
                  className="workspace-tab__close"
                  title={closeLabel}
                  aria-label={closeLabel}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseTab?.(tab);
                  }}
                >
                  <span aria-hidden="true">×</span>
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      {dragGhost ? (
        <div
          className="workspace-tab-drag-ghost"
          style={{ left: dragGhost.x, top: dragGhost.y }}
          aria-hidden="true"
        >
          {dragGhost.title}
        </div>
      ) : null}
      {contextMenu ? (
        <div
          ref={menuRef}
          className="workspace-tab-context-menu"
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          {canDetachTab(contextMenu.tab) ? (
            <button
              type="button"
              role="menuitem"
              className="workspace-tab-context-menu__item"
              onClick={() => {
                detach(contextMenu.tab);
                setContextMenu(null);
              }}
            >
              {openLabel}
            </button>
          ) : null}
          {canCloseTab(contextMenu.tab) ? (
            <button
              type="button"
              role="menuitem"
              className="workspace-tab-context-menu__item"
              onClick={() => {
                onCloseTab?.(contextMenu.tab);
                setContextMenu(null);
              }}
            >
              {closeMenuLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
