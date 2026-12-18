import { useIntl } from '@umijs/max';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SESSION_TYPE } from '@/constants/session';
import { STATUS } from '@/constants/status';
import { useStyles } from '../../style';
import ClarificationDrawer, {
  type ClarificationBatch,
} from '../ClarificationDrawer';
import ToolApprovalDrawer, {
  type ToolApprovalBatch,
} from '../ToolApprovalDrawer';
import { BackgroundJobDock } from './BackgroundJobDock';
import { isChatRunActive } from './chatRunModel';
import Footer from './Footer';
import Header from './Header';
import type { SubAgentLiveMap, SubAgentTimelineItem } from './subAgentTypes';
import TimelineList from './TimelineList';

interface ChatMainProps {
  currentSession: any;
  instances: any[];
  selectedModelRouteId?: number;
  onModelRouteChange: (id: number | undefined) => void;
  modelRoutes: any[];
  reasoningCapability?: any;
  reasoningEffort?: string;
  onReasoningChange: (level: string) => void;
  sseConnected: boolean;
  messages: any[];
  /** Flattened unified timeline rows (replaces the old multi-source assembly rendering). */
  timeline: any[];
  timelineHasMore: boolean;
  onLoadOlderTimeline: () => void;
  onRespondClarify: (row: any, response: string) => void;
  loadSubAgentSteps: (id: number) => Promise<SubAgentTimelineItem[]>;
  /** Sub-agent live steps (purely SSE-driven, aggregated by subAgentRunId). */
  subAgentLive?: SubAgentLiveMap;
  /** Immediate hint while tool arguments are still being generated. */
  preparingTool?: { publishId?: string; name?: string } | null;
  hasMoreHistory: boolean;
  onLoadMoreHistory: () => void;
  inputValue: string;
  onInputValueChange: (v: string) => void;
  sending: boolean;
  runActive?: boolean;
  stopping?: boolean;
  /** Desktop devices available for local tools. */
  deviceConnections?: any[];
  deviceConnectionId?: number;
  onDeviceConnectionChange?: (value?: number) => void;
  /** Authoritative runtime values (aggregated from source tables): the single source for the send lock / pending judgment. */
  runtimeState?: any;
  onSendMessage: () => void;
  onCancelSend: () => void;
  onCancelClarification?: (clarification: any) => void;
  onExpandOpen: () => void;
  sessionPanelOpen: boolean;
  onTogglePanel: () => void;
  /** Session-level usage aggregation (shown as a floating bar at the bottom of the chat area). */
  runMode?: 'WRITE' | 'READ_ONLY';
  onRunModeChange?: (mode: 'WRITE' | 'READ_ONLY') => void;
  activeInputMode?: string;
  effectiveActiveInputMode?: string;
  onActiveInputModeChange?: (mode?: 'APPEND' | 'INTERRUPT') => void;
  toolApprovalBatch?: ToolApprovalBatch | null;
  toolApprovalSubmitting?: boolean;
  onResolveToolApproval?: (
    decisions: Array<{ callId: string; decision: string }>,
  ) => void;
  onOpenToolApproval?: (row: any) => void;
  clarificationBatch?: ClarificationBatch | null;
  clarificationSubmitting?: boolean;
  onResolveClarifications?: (
    answers: Array<{
      clarificationId: string;
      selected?: string[];
      text?: string;
    }>,
  ) => void;
  onCancelClarifications?: () => void;
  queuedMessages?: any[];
  onWithdrawQueued?: (queueId: string) => void;
  /** Move a running sync tool call to background observation. */
  onBackgroundTool?: (row: any) => Promise<void> | void;
  /** Number of running foreground callback tools available to move to background. */
  backgroundableCount?: number;
  backgroundingAll?: boolean;
  onBackgroundAll?: () => void;
  runningBackgroundJobs?: any[];
  stoppingBackgroundJobIds?: Record<string, boolean>;
  onStopBackgroundJob?: (jobId: string) => Promise<void> | void;
  /**
   * Training surface drives a Worker instance whose console switch is intentionally off; the server
   * allows the owner through, so the UX lock must be lifted here as well.
   */
  trainingMode?: boolean;
  /** Training hides the console session panel (its Worker rail already shows the live state). */
  hideSessionPanel?: boolean;
  /** Embedded in a drawer: hide the page header but keep the chat stage/scroll. */
  embedded?: boolean;
  /** Minimal standalone surface: slim header actions without console panel entry. */
  minimal?: boolean;
  onNewChat?: () => void;
  onOpenConsole?: () => void;
  onSwitchToLite?: () => void;
  /** Internal sessions (router/worker/group router) are view-only. */
  readOnly?: boolean;
}

export default function ChatMain({
  currentSession,
  instances,
  selectedModelRouteId,
  onModelRouteChange,
  modelRoutes,
  reasoningCapability,
  reasoningEffort,
  onReasoningChange,
  sseConnected,
  messages,
  timeline,
  timelineHasMore,
  onLoadOlderTimeline,
  onRespondClarify,
  onCancelClarification,
  loadSubAgentSteps,
  subAgentLive,
  preparingTool,
  inputValue,
  onInputValueChange,
  sending,
  runActive,
  stopping = false,
  deviceConnections = [],
  deviceConnectionId,
  onDeviceConnectionChange,
  runtimeState,
  onSendMessage,
  onCancelSend,
  onExpandOpen,
  sessionPanelOpen,
  onTogglePanel,
  runMode = 'WRITE',
  onRunModeChange,
  activeInputMode,
  effectiveActiveInputMode,
  onActiveInputModeChange,
  toolApprovalBatch,
  toolApprovalSubmitting,
  onResolveToolApproval,
  onOpenToolApproval,
  clarificationBatch,
  clarificationSubmitting,
  onResolveClarifications,
  onCancelClarifications,
  queuedMessages = [],
  onWithdrawQueued,
  onBackgroundTool,
  backgroundableCount = 0,
  backgroundingAll = false,
  onBackgroundAll,
  runningBackgroundJobs = [],
  stoppingBackgroundJobIds = {},
  onStopBackgroundJob,
  trainingMode = false,
  hideSessionPanel = false,
  embedded = false,
  minimal = false,
  onNewChat,
  onOpenConsole,
  onSwitchToLite,
  readOnly = false,
}: ChatMainProps) {
  const sessionKey = currentSession?.id || '';
  const intl = useIntl();
  const { styles } = useStyles();
  const messagesRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const timelineWrapRef = useRef<HTMLDivElement>(null);

  const hasMessages =
    messages.some((m: any) => m.content && m.content !== '{}') ||
    timeline.length > 0;

  // Running background jobs live in the floating bottom-left dock instead of the message flow;
  // settled cards remain in the timeline as the result/history record.
  const visibleTimeline = timeline.filter((row: any) => {
    if (row?.kind !== 'background_job') return true;
    const status = String(
      row?.content?.status ?? row?.content?.state ?? row?.state ?? '',
    ).toUpperCase();
    return status !== 'RUNNING';
  });

  // A single scroll container (.messages) owns message scrolling:
  // - stickRef continuously records "is the user near the bottom" on scroll (position before
  //   growth, fixing large >160px growth that would not auto-scroll);
  // - ResizeObserver watches the content wrapper: any content height change (sub-agent expand /
  //   async steps / SSE streaming / tool block expand / image load / large merge) scrolls to the
  //   bottom while "the user was already at the bottom", without interrupting scroll-up / older loads.
  const stickRef = useRef(true);
  const programmaticScrollRef = useRef(false);
  const lastScrollHeightRef = useRef(0);
  const lastScrollTopRef = useRef(0);
  useEffect(() => {
    const el = messagesRef.current;
    const inner = timelineWrapRef.current;
    if (!el || !inner) return;
    lastScrollHeightRef.current = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;

    const scrollToBottom = () => {
      if (!stickRef.current) return;
      programmaticScrollRef.current = true;
      el.scrollTop = el.scrollHeight;
      lastScrollHeightRef.current = el.scrollHeight;
      lastScrollTopRef.current = el.scrollTop;
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false;
      });
    };
    const onScroll = () => {
      if (programmaticScrollRef.current) return;
      const height = el.scrollHeight;
      const scrollTop = el.scrollTop;
      const grew = height > lastScrollHeightRef.current + 1;
      const userScrolledUp = scrollTop < lastScrollTopRef.current - 1;
      lastScrollHeightRef.current = height;
      lastScrollTopRef.current = scrollTop;
      const distance = height - scrollTop - el.clientHeight;
      // Content growth itself also fires scroll (scroll anchoring / browser clamping), so it
      // cannot be used to decide the user left the bottom
      if (grew && stickRef.current && !userScrolledUp) return;
      stickRef.current = distance < 160;
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(() => {
      lastScrollHeightRef.current = el.scrollHeight;
      scrollToBottom();
    });
    ro.observe(inner);
    scrollToBottom();
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro.disconnect();
    };
  }, [hasMessages]);

  // When new rows arrive (long messages / todos / screenshots), pin to the bottom once more
  // in addition to the ResizeObserver.
  const lastTimelineKey = (() => {
    const last = timeline[timeline.length - 1];
    return `${timeline.length}:${last?.seq ?? ''}:${last?.state ?? ''}`;
  })();
  useEffect(() => {
    if (!stickRef.current) return;
    const el = messagesRef.current;
    if (!el) return;
    const raf = requestAnimationFrame(() => {
      if (!stickRef.current) return;
      programmaticScrollRef.current = true;
      el.scrollTop = el.scrollHeight;
      lastScrollHeightRef.current = el.scrollHeight;
      lastScrollTopRef.current = el.scrollTop;
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false;
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [lastTimelineKey]);

  // The input lock trusts only the runtime-state API (aggregated from source tables):
  // the timeline is only responsible for rendering and does not take part in decisions
  const hasPendingClarifications =
    Number(runtimeState?.pendingClarifications || 0) > 0;

  // Disable input when the instance has console sessions disabled (the server enforces this
  // too; here it is only for consistent UX). Training sessions are the exception: they are created
  // on a Worker instance with the console switch off, and the server lets the owner drive them.
  const consoleBlocked =
    !trainingMode &&
    instances.find((i: any) => i.id === currentSession?.agentInstanceId)
      ?.allowConsoleSession === false;

  useEffect(() => {
    const el = footerRef.current;
    if (!el) {
      setFooterHeight(0);
      return;
    }
    const update = () => setFooterHeight(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasMessages, consoleBlocked, inputValue, sending]);

  const footerProps = {
    inputValue,
    onInputValueChange,
    sending,
    running:
      runActive ?? isChatRunActive({ runStatus: runtimeState?.runStatus }),
    stopping,
    deviceConnections,
    deviceConnectionId,
    onDeviceConnectionChange,
    hasPendingClarifications,
    hasPendingToolApproval: Number(runtimeState?.pendingToolApprovals || 0) > 0,
    onSendMessage,
    onCancel: onCancelSend,
    onExpandOpen,
    sessionKey,
    sessionId: currentSession?.id,
    consoleBlocked,
    runMode,
    onRunModeChange,
    activeInputMode,
    effectiveActiveInputMode,
    onActiveInputModeChange,
  };

  return (
    <>
      {embedded ? null : (
        <Header
          currentSession={currentSession}
          instances={instances}
          selectedModelRouteId={selectedModelRouteId}
          onModelRouteChange={onModelRouteChange}
          modelRoutes={modelRoutes}
          reasoningCapability={reasoningCapability}
          reasoningEffort={reasoningEffort}
          onReasoningChange={onReasoningChange}
          sseConnected={sseConnected}
          sessionPanelOpen={sessionPanelOpen}
          onTogglePanel={onTogglePanel}
          hideSessionPanel={hideSessionPanel}
          backgroundableCount={backgroundableCount}
          backgroundingAll={backgroundingAll}
          onBackgroundAll={onBackgroundAll}
          minimal={minimal}
          onNewChat={onNewChat}
          onOpenConsole={onOpenConsole}
          onSwitchToLite={onSwitchToLite}
        />
      )}
      {readOnly && (
        <div
          style={{
            padding: '6px 16px',
            fontSize: 12,
            color: '#8c8c8c',
            background: '#fafafa',
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          {currentSession?.sessionType === SESSION_TYPE.PROJECT_ROUTER &&
          !currentSession?.parentSessionId
            ? intl.formatMessage({
                id: 'pages.chat.projectBaselineReadOnly',
                defaultMessage:
                  'The project baseline is read-only. Continue in your own user fork from the project assistant.',
              })
            : intl.formatMessage({
                id: 'pages.chat.readOnlyHint',
                defaultMessage:
                  'Read-only conversation: other users or an internal session',
              })}
        </div>
      )}
      <div className={styles.chatStage}>
        {hasMessages ? (
          <div ref={messagesRef} className={styles.messages}>
            <div
              ref={timelineWrapRef}
              style={{ width: '100%', minWidth: 0, flexShrink: 0 }}
            >
              <TimelineList
                rows={visibleTimeline}
                hasMore={timelineHasMore}
                sessionId={currentSession?.id}
                onLoadOlder={onLoadOlderTimeline}
                onRespondClarify={onRespondClarify}
                onOpenToolApproval={onOpenToolApproval}
                onCancelClarification={(row: any) =>
                  onCancelClarification?.({
                    ...row,
                    sessionId: currentSession?.id,
                  })
                }
                onWithdrawQueued={onWithdrawQueued}
                onBackgroundTool={onBackgroundTool}
                onStopBackgroundJob={onStopBackgroundJob}
                stoppingBackgroundJobIds={stoppingBackgroundJobIds}
                loadSubAgentSteps={loadSubAgentSteps}
                subAgentLive={subAgentLive}
                preparingTool={preparingTool}
                retryState={
                  runtimeState?.runStatus === STATUS.RUN.WAITING &&
                  runtimeState?.waitKind === 'LLM_RETRY' &&
                  runtimeState?.runId != null
                    ? {
                        runId: Number(runtimeState.runId),
                        attempt: runtimeState.retryAttempt,
                        max: runtimeState.retryMax,
                        remainingMs: Number(runtimeState.retryRemainingMs || 0),
                      }
                    : null
                }
              />
            </div>
          </div>
        ) : (
          <div className={styles.footerCenter}>
            {readOnly ? (
              <div
                style={{ padding: 24, color: '#8c8c8c', textAlign: 'center' }}
              >
                {currentSession?.sessionType === SESSION_TYPE.GROUP_ROUTER
                  ? intl.formatMessage({
                      id: 'pages.chat.groupRouterEmpty',
                      defaultMessage:
                        'No routing batches yet. @mentions are delivered directly and bypass the Group Router.',
                    })
                  : intl.formatMessage({
                      id: 'pages.chat.readOnlyEmpty',
                      defaultMessage:
                        'No runs recorded for this read-only session.',
                    })}
              </div>
            ) : (
              <Footer {...footerProps} />
            )}
          </div>
        )}
        {queuedMessages.length > 0 && (
          <div
            style={{
              padding: '4px 16px 0',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {queuedMessages.map((item: any) => (
              <div
                key={item.queueId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  color: '#8c8c8c',
                  background: '#fffbe6',
                  border: '1px solid #ffe58f',
                  borderRadius: 8,
                  padding: '4px 8px',
                }}
              >
                <span
                  style={{
                    flex: 1,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {intl.formatMessage(
                    {
                      id: 'pages.chat.queued',
                      defaultMessage: 'Queued: {text}',
                    },
                    { text: item.text },
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => onWithdrawQueued?.(item.queueId)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#1677ff',
                    cursor: 'pointer',
                  }}
                >
                  {intl.formatMessage({
                    id: 'pages.chat.withdraw',
                    defaultMessage: 'Withdraw',
                  })}
                </button>
              </div>
            ))}
          </div>
        )}
        {hasMessages && !readOnly && (
          <div ref={footerRef} className={styles.footer}>
            <Footer {...footerProps} />
          </div>
        )}
        <BackgroundJobDock
          jobs={runningBackgroundJobs}
          stoppingJobIds={stoppingBackgroundJobIds}
          onStop={onStopBackgroundJob}
          bottomOffset={footerHeight}
          canStop={!readOnly}
        />
        <ToolApprovalDrawer
          open={!!toolApprovalBatch}
          batch={toolApprovalBatch || null}
          submitting={toolApprovalSubmitting}
          bottomOffset={footerHeight}
          onResolve={(decisions) => onResolveToolApproval?.(decisions)}
        />
        <ClarificationDrawer
          open={!!clarificationBatch?.items?.length}
          batch={clarificationBatch || null}
          submitting={clarificationSubmitting}
          bottomOffset={footerHeight}
          onResolve={(answers) => onResolveClarifications?.(answers)}
          onCancel={onCancelClarifications}
        />
      </div>
    </>
  );
}
