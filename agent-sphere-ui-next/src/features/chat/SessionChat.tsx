import {
  BarChartOutlined,
  DesktopOutlined,
  ExportOutlined,
  HistoryOutlined,
  KeyOutlined,
  LoadingOutlined,
  RobotOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import {
  type InfiniteData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { history, useIntl, useParams } from '@umijs/max';
import { App as AntApp, Button, Drawer, Spin } from 'antd';
import {
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ROUTES } from '@/constants/routes';
import {
  ACTIVE_INPUT_MODE,
  ACTIVE_RUN_STATUSES,
  type ActiveInputMode,
  RUN_MODE,
  type RunMode,
  SSE_STATUS,
} from '@/constants/status';
import { INPUT_WITHDRAW_RESULT, TIMELINE_KIND } from '@/constants/timeline';
import { TIMING } from '@/constants/timing';
import { DOCK_LAYOUT, UI_STORAGE_KEYS } from '@/constants/ui';
import {
  BACKGROUND_JOB_DELIVERY_MODE,
  type BackgroundJobLike,
  backgroundJobRecordId,
  mergeBackgroundJobs,
  normalizeRunningBackgroundJobs,
  removeBackgroundJob,
  stopBackgroundJobRow,
  toBackgroundJobRow,
} from '@/features/chat/backgroundJobModel';
import {
  buildSessionPath,
  CHAT_SURFACE_BASE_PATH,
  type ChatSurface,
  normalizeChatBasePath,
} from '@/features/chat/chatSurface';
import { BackgroundJobDock } from '@/features/chat/components/BackgroundJobDock';
import { ChatComposer } from '@/features/chat/components/ChatComposer';
import {
  ObservabilityDock,
  type ObsTab,
} from '@/features/chat/components/ObservabilityDock';
import { PendingActions } from '@/features/chat/components/PendingActions';
import { SessionStrip } from '@/features/chat/components/SessionStrip';
import { Timeline } from '@/features/chat/components/Timeline';
import {
  CHAT_DEVICE_AUTO_VALUE,
  CHAT_MESSAGE_MAX_LENGTH,
  REASONING_DEFAULT_LABEL_KEY,
  REASONING_LEVEL_LABEL_KEYS,
} from '@/features/chat/constants';
import { useMediaQuery } from '@/features/chat/hooks/useMediaQuery';
import { useRuntimeStream } from '@/features/chat/hooks/useRuntimeStream';
import {
  timelineQueryKey,
  useSessionTimeline,
} from '@/features/chat/hooks/useSessionTimeline';
import {
  type ComposerAttachment,
  clampDockWidth,
  isHistoryUpNavigationAllowed,
  parsePositiveInt,
  type SelectOption,
  validateChatAttachment,
} from '@/features/chat/model';
import {
  mergeOptimisticTimelineRows,
  OPTIMISTIC_MESSAGE_STATUS,
  type OptimisticUserMessage,
  removeSettledOptimisticMessages,
} from '@/features/chat/optimistic';
import { shouldFallbackToChatOnSessionError } from '@/features/chat/routeSession';
import {
  type OpenSessionTab,
  readStoredActiveSessionMap,
  readStoredSessionTabs,
  writeStoredActiveSessionMap,
  writeStoredSessionTabs,
} from '@/features/chat/tabStorage';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import {
  appendCompactionStreamDelta,
  appendStreamingDelta,
  applyCompactionStatus,
  COMPACTION_STATE,
  type CompactionStreamMap,
  classifyStreamDelta,
  compactionSeq,
  compactionStatusState,
  isTerminalRunEvent,
  mergeCompactionStreamRows,
  parseStreamKey,
  pruneCompactionStreams,
  pruneStreamingDeltas,
  RUNTIME_EVENT,
  RUNTIME_SUBTYPE,
  STREAM_DELTA_KIND,
  type StreamingDeltaMap,
} from '@/models/chatStream';
import {
  highestTimelineSeq,
  rowKind,
  type TimelinePage,
  type TimelineRow,
  visibleTimelineRows,
} from '@/models/timeline';
import { deviceApi } from '@/services/agentSphere/devices';
import { instanceApi } from '@/services/agentSphere/instances';
import { modelApi } from '@/services/agentSphere/models';
import { sessionApi } from '@/services/agentSphere/sessions';
import { toErrorMessage } from '@/services/http';
import { contextPercent, formatTokens } from '@/utils/format';
import { tenantQueryKey } from '@/utils/queryKeys';
import './chat.css';

const CONTEXT_RING_RADIUS = 8;
const CONTEXT_RING_VIEWBOX = 22;
const CONTEXT_RING_CENTER = 11;

function currentViewportWidth(): number {
  return typeof window === 'undefined'
    ? DOCK_LAYOUT.DEFAULT_WIDTH / DOCK_LAYOUT.MAX_RATIO
    : window.innerWidth;
}

function readStoredInstanceId(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.sessionStorage.getItem(
      UI_STORAGE_KEYS.SELECTED_INSTANCE,
    );
    const value = Number(raw);
    return raw != null && raw !== '' && Number.isFinite(value) && value > 0
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

function readStoredDockWidth(): number {
  const viewportWidth = currentViewportWidth();
  try {
    const raw = window.localStorage.getItem(UI_STORAGE_KEYS.DOCK_WIDTH);
    const value = Number(raw);
    if (raw != null && raw !== '' && Number.isFinite(value)) {
      return clampDockWidth(value, viewportWidth);
    }
  } catch {
    // Ignore unavailable storage.
  }
  return clampDockWidth(DOCK_LAYOUT.DEFAULT_WIDTH, viewportWidth);
}

function contextRing(percent: number) {
  const circumference = 2 * Math.PI * CONTEXT_RING_RADIUS;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference * (1 - clamped / 100);
  return (
    <span className="ctx-ring" aria-hidden="true">
      <svg viewBox={`0 0 ${CONTEXT_RING_VIEWBOX} ${CONTEXT_RING_VIEWBOX}`}>
        <circle
          className="ctx-ring-track"
          cx={CONTEXT_RING_CENTER}
          cy={CONTEXT_RING_CENTER}
          r={CONTEXT_RING_RADIUS}
        />
        <circle
          className="ctx-ring-fill"
          cx={CONTEXT_RING_CENTER}
          cy={CONTEXT_RING_CENTER}
          r={CONTEXT_RING_RADIUS}
          strokeDasharray={circumference.toFixed(2)}
          strokeDashoffset={offset.toFixed(2)}
        />
      </svg>
    </span>
  );
}

function releaseAttachmentPreview(
  attachment: ComposerAttachment | null | undefined,
) {
  if (attachment?.previewUrl) {
    URL.revokeObjectURL(attachment.previewUrl);
  }
}

interface SessionChatProps {
  sessionId?: number;
  trainingMode?: boolean;
  embedded?: boolean;
  /** Visual surface: console keeps full chrome; minimal hides console-only panels. */
  surface?: ChatSurface;
  /** Route base path for session navigation; defaults by surface. */
  basePath?: string;
  onSseStatusChange?: (connected: boolean) => void;
}

export function SessionChat({
  sessionId: sessionIdOverride,
  trainingMode = false,
  embedded = false,
  surface = 'console',
  basePath,
  onSseStatusChange,
}: SessionChatProps = {}) {
  const intl = useIntl();
  const params = useParams<{ sessionId?: string }>();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const routeSessionId =
    sessionIdOverride ?? parsePositiveInt(params.sessionId);
  const embeddedMode = trainingMode || embedded;
  const minimal = surface === 'minimal';
  const resolvedBasePath = normalizeChatBasePath(
    basePath ?? CHAT_SURFACE_BASE_PATH[surface],
  );
  const compactDock = useMediaQuery(
    `(max-width: ${DOCK_LAYOUT.COMPACT_BREAKPOINT}px)`,
  );

  const [selectedInstanceId, setSelectedInstanceId] = useState<
    number | undefined
  >(readStoredInstanceId);
  const [openTabs, setOpenTabs] = useState<OpenSessionTab[]>(
    readStoredSessionTabs,
  );
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [streamingDeltas, setStreamingDeltas] = useState<StreamingDeltaMap>({});
  const [compactionStreams, setCompactionStreams] =
    useState<CompactionStreamMap>({});
  const [stoppingBackgroundJobIds, setStoppingBackgroundJobIds] = useState<
    Record<string, boolean>
  >({});
  const [backgroundingAll, setBackgroundingAll] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<
    OptimisticUserMessage[]
  >([]);
  const [runMode, setRunMode] = useState<RunMode>(RUN_MODE.WRITE);
  const [activeInputMode, setActiveInputMode] = useState('');
  const [deviceConnectionId, setDeviceConnectionId] = useState<number>();
  const [modelRouteId, setModelRouteId] = useState<number>();
  const [reasoningEffort, setReasoningEffort] = useState<string>();
  const [obsTabs, setObsTabs] = useState<ObsTab[]>([]);
  const [obsActiveTab, setObsActiveTab] = useState<ObsTab>('usage');
  const [dockWidth, setDockWidth] = useState<number>(readStoredDockWidth);

  const lastRunningBackgroundJobSignatureRef = useRef('');
  const refreshTimerRef = useRef<number | undefined>(undefined);
  const finishClearTimerRef = useRef<number | undefined>(undefined);
  const finishEpochRef = useRef(0);
  const timelineRowsRef = useRef<TimelineRow[]>([]);
  const sessionEpochRef = useRef(0);
  const sendTokenRef = useRef(0);
  const pendingSendSessionIdRef = useRef<number | undefined>(undefined);
  const historyRunIdRef = useRef<number | undefined>(undefined);
  const historyDraftRef = useRef('');
  const historyLoadingRef = useRef(false);
  const attachmentsRef = useRef<ComposerAttachment[]>(attachments);
  const inputRef = useRef(input);
  const activeSessionIdRef = useRef<number | undefined>(undefined);
  const activeSessionByInstanceRef = useRef<Record<string, number>>(
    readStoredActiveSessionMap(),
  );
  const rememberSelectedInstance = useCallback((id?: number) => {
    if (id == null) return;
    setSelectedInstanceId(Number(id));
    try {
      window.sessionStorage.setItem(
        UI_STORAGE_KEYS.SELECTED_INSTANCE,
        String(Math.round(Number(id))),
      );
    } catch {
      // Ignore unavailable storage.
    }
  }, []);
  const rememberActiveSession = useCallback(
    (instanceId: number | undefined, sessionId: number | undefined) => {
      if (instanceId == null) return;
      const key = String(Math.round(Number(instanceId)));
      const nextMap = { ...activeSessionByInstanceRef.current };
      if (sessionId == null) {
        if (!(key in nextMap)) return;
        delete nextMap[key];
      } else {
        const nextId = Number(sessionId);
        if (nextMap[key] === nextId) return;
        nextMap[key] = nextId;
      }
      activeSessionByInstanceRef.current = nextMap;
      writeStoredActiveSessionMap(nextMap);
    },
    [],
  );
  const syncRememberedAfterTabRemoval = useCallback(
    (removedIds: Set<number>, remainingTabs: OpenSessionTab[]) => {
      const nextMap = { ...activeSessionByInstanceRef.current };
      let changed = false;
      for (const key of Object.keys(nextMap)) {
        if (!removedIds.has(Number(nextMap[key]))) continue;
        const fallback = remainingTabs
          .filter((tab) => String(tab.agentInstanceId) === key)
          .slice(-1)[0];
        if (fallback) nextMap[key] = fallback.id;
        else delete nextMap[key];
        changed = true;
      }
      if (!changed) return;
      activeSessionByInstanceRef.current = nextMap;
      writeStoredActiveSessionMap(nextMap);
    },
    [],
  );

  useEffect(() => {
    if (!embeddedMode) {
      writeStoredSessionTabs(openTabs);
    }
  }, [openTabs, embeddedMode]);

  const instancesQuery = useQuery({
    queryKey: instanceQueryKeys.all(tenantId),
    queryFn: ({ signal }) => instanceApi.listAll({ signal }),
  });
  const routeSessionQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-detail', routeSessionId),
    queryFn: ({ signal }) =>
      sessionApi.get(routeSessionId as number, { signal }),
    enabled: Boolean(routeSessionId),
  });
  const routesQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'model-routes'),
    queryFn: ({ signal }) => modelApi.routes({}, { signal }),
  });
  const devicesQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'devices'),
    queryFn: ({ signal }) => deviceApi.list({ signal }),
  });

  const instances = instancesQuery.data || [];
  const routeSession = routeSessionId
    ? routeSessionQuery.data || undefined
    : undefined;
  const selectedInstanceAvailable =
    selectedInstanceId != null &&
    instances.some((item) => Number(item.id) === Number(selectedInstanceId));
  const resolvedInstanceId =
    routeSession?.agentInstanceId ??
    (selectedInstanceAvailable ? selectedInstanceId : undefined) ??
    instances[0]?.id;
  const activeSession = routeSession;
  const activeSessionId = activeSession?.id;
  const currentInstanceId =
    activeSession?.agentInstanceId ?? resolvedInstanceId;
  const activeInstance = instances.find(
    (item) => item.id === currentInstanceId,
  );

  useEffect(() => {
    if (
      shouldFallbackToChatOnSessionError({
        embeddedMode,
        routeSessionId,
        sessionQueryFailed: routeSessionQuery.isError,
        tenantId,
      })
    ) {
      history.replace(ROUTES.CHAT);
    }
  }, [embeddedMode, routeSessionId, routeSessionQuery.isError, tenantId]);

  useEffect(() => {
    if (embeddedMode) return;
    if (
      routeSession?.agentInstanceId != null &&
      routeSession.agentInstanceId !== selectedInstanceId
    ) {
      rememberSelectedInstance(routeSession.agentInstanceId);
    }
  }, [
    routeSession?.agentInstanceId,
    selectedInstanceId,
    rememberSelectedInstance,
    embeddedMode,
  ]);

  useEffect(() => {
    if (!routeSession?.id || embeddedMode) return;
    if (routeSession.agentInstanceId != null) {
      rememberActiveSession(
        Number(routeSession.agentInstanceId),
        Number(routeSession.id),
      );
    }
    setOpenTabs((previous) => {
      const nextTab: OpenSessionTab = {
        id: routeSession.id,
        title: routeSession.title || '',
        agentInstanceId: routeSession.agentInstanceId,
      };
      const index = previous.findIndex((tab) => tab.id === nextTab.id);
      if (index < 0) return [...previous, nextTab];
      const current = previous[index];
      if (
        current.title === nextTab.title &&
        current.agentInstanceId === nextTab.agentInstanceId
      ) {
        return previous;
      }
      const next = [...previous];
      next[index] = nextTab;
      return next;
    });
  }, [
    routeSession?.id,
    routeSession?.title,
    routeSession?.agentInstanceId,
    rememberActiveSession,
    embeddedMode,
  ]);

  const {
    query: timelineQuery,
    rows: timelineRows,
    refresh: refreshTimeline,
  } = useSessionTimeline(activeSessionId);
  const runtimeStateQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'runtime-state', activeSessionId),
    queryFn: ({ signal }) =>
      sessionApi.runtimeState(activeSessionId as number, { signal }),
    enabled: Boolean(activeSessionId),
  });
  const reasoningQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'session-reasoning',
      activeSessionId,
      modelRouteId,
    ),
    queryFn: ({ signal }) =>
      sessionApi.reasoning(activeSessionId as number, modelRouteId, {
        signal,
      }),
    enabled: Boolean(activeSessionId && modelRouteId),
  });
  const usageForRingQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-usage', activeSessionId),
    queryFn: ({ signal }) =>
      sessionApi.usage(activeSessionId as number, { signal }),
    enabled: Boolean(activeSessionId),
  });
  const backgroundJobsQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'session-background-jobs',
      activeSessionId,
    ),
    queryFn: ({ signal }) =>
      sessionApi.backgroundJobs(
        activeSessionId as number,
        {
          deliveryMode: BACKGROUND_JOB_DELIVERY_MODE,
        },
        { signal },
      ),
    enabled: Boolean(activeSessionId),
    refetchInterval: activeSessionId ? TIMING.BACKGROUND_JOB_POLL_MS : false,
  });
  const runningBackgroundJobs = useMemo(
    () => normalizeRunningBackgroundJobs(backgroundJobsQuery.data),
    [backgroundJobsQuery.data],
  );
  const runningBackgroundJobSignature = runningBackgroundJobs
    .map((job) => `${job.jobId ?? ''}:${job.status ?? ''}`)
    .join('|');
  useEffect(() => {
    if (
      runningBackgroundJobSignature ===
      lastRunningBackgroundJobSignatureRef.current
    ) {
      return;
    }
    lastRunningBackgroundJobSignatureRef.current =
      runningBackgroundJobSignature;
    if (activeSessionId) void refreshTimeline(activeSessionId);
  }, [runningBackgroundJobSignature, activeSessionId, refreshTimeline]);

  const runtimeState = runtimeStateQuery.data;
  const runtimeRunning = ACTIVE_RUN_STATUSES.has(
    String(runtimeState?.runStatus || ''),
  );
  const effectiveActiveInputMode: ActiveInputMode =
    (runtimeState?.activeInputMode as ActiveInputMode) ||
    ACTIVE_INPUT_MODE.APPEND;
  const reasoningLevels = reasoningQuery.data?.levels || [];
  const effectiveReasoning =
    reasoningEffort ||
    reasoningQuery.data?.selectedLevel ||
    reasoningQuery.data?.defaultLevel;
  const liveTimelineRows = useMemo(
    () => mergeCompactionStreamRows(timelineRows, compactionStreams),
    [timelineRows, compactionStreams],
  );
  const reconciledTimelineRows = useMemo(() => {
    if (!runningBackgroundJobs.length) return liveTimelineRows;
    const byCallId = new Map<string, BackgroundJobLike>();
    for (const job of runningBackgroundJobs) {
      const callId = String(job?.callId ?? '');
      if (callId) byCallId.set(callId, job);
    }
    if (!byCallId.size) return liveTimelineRows;
    return liveTimelineRows.map((row) => {
      if (rowKind(row) !== TIMELINE_KIND.TOOL) return row;
      const callId = String(row?.content?.callId ?? '');
      const job = callId ? byCallId.get(callId) : undefined;
      return job ? toBackgroundJobRow(row, job) : row;
    });
  }, [liveTimelineRows, runningBackgroundJobs]);
  const visibleRows = useMemo(
    () =>
      visibleTimelineRows(
        mergeOptimisticTimelineRows(
          reconciledTimelineRows,
          optimisticMessages,
          activeSessionId,
        ),
      ),
    [reconciledTimelineRows, optimisticMessages, activeSessionId],
  );
  timelineRowsRef.current = liveTimelineRows;
  const backgroundableCount = useMemo(
    () =>
      visibleRows.filter(
        (row) =>
          rowKind(row) === TIMELINE_KIND.TOOL &&
          Boolean(row?.content?.backgroundable) &&
          !row?.content?.backgrounded,
      ).length,
    [visibleRows],
  );
  const timelineLoading = timelineQuery.isLoading && Boolean(activeSessionId);
  const streamingActive = useMemo(
    () => Object.keys(streamingDeltas).length > 0,
    [streamingDeltas],
  );

  const selectedRoute = useMemo(
    () =>
      routesQuery.data?.find((route: any) => route.id === modelRouteId) ||
      routesQuery.data?.find(
        (route: any) => route.id === activeInstance?.modelRouteId,
      ),
    [routesQuery.data, modelRouteId, activeInstance?.modelRouteId],
  );
  const maxInputTokens = selectedRoute?.maxInputTokens;
  const readOnly = Boolean(activeSession?.readOnly);
  const sendBlocked = runtimeState?.canSend === false;

  attachmentsRef.current = attachments;
  inputRef.current = input;
  activeSessionIdRef.current = activeSessionId;

  const clearFinishTimer = useCallback(() => {
    finishEpochRef.current += 1;
    if (finishClearTimerRef.current) {
      window.clearTimeout(finishClearTimerRef.current);
      finishClearTimerRef.current = undefined;
    }
  }, []);

  const refreshSessionQueries = useCallback(
    (sessionId: number) => {
      const timelineRefresh = refreshTimeline(sessionId);
      const keys: Array<readonly unknown[]> = [
        tenantQueryKey(tenantId, 'runtime-state', sessionId),
        tenantQueryKey(tenantId, 'session-usage', sessionId),
        tenantQueryKey(tenantId, 'session-context', sessionId),
        tenantQueryKey(tenantId, 'session-tool-stats', sessionId),
        tenantQueryKey(tenantId, 'session-latest-tools', sessionId),
        tenantQueryKey(tenantId, 'session-pending-approvals', sessionId),
        tenantQueryKey(tenantId, 'session-pending-clarifications', sessionId),
        tenantQueryKey(tenantId, 'session-reasoning', sessionId),
        tenantQueryKey(tenantId, 'session-background-jobs', sessionId),
      ];
      for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
      }
      return timelineRefresh;
    },
    [queryClient, refreshTimeline, tenantId],
  );

  const invalidateRuntime = useCallback(() => {
    if (!activeSessionId) return Promise.resolve();
    return refreshSessionQueries(activeSessionId);
  }, [activeSessionId, refreshSessionQueries]);

  const scheduleRuntimeRefresh = useCallback(() => {
    if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = undefined;
      void invalidateRuntime();
    }, TIMING.RUNTIME_REFRESH_DEBOUNCE_MS);
  }, [invalidateRuntime]);

  const patchTimelineRows = useCallback(
    (sessionId: number, updater: (row: TimelineRow) => TimelineRow) => {
      queryClient.setQueryData<InfiniteData<TimelinePage>>(
        timelineQueryKey(tenantId, sessionId),
        (old) => {
          if (!old) return old;
          let changed = false;
          const pages = old.pages.map((page) => {
            let pageChanged = false;
            const rows = (page.rows ?? []).map((row) => {
              const next = updater(row);
              if (next !== row) pageChanged = true;
              return next;
            });
            if (!pageChanged) return page;
            changed = true;
            return { ...page, rows };
          });
          return changed ? { ...old, pages } : old;
        },
      );
    },
    [queryClient, tenantId],
  );

  const handleBackgroundTool = useCallback(
    async (row: TimelineRow) => {
      const sid = activeSessionId;
      if (!sid || readOnly) return;
      let recordId = backgroundJobRecordId(row);
      if (recordId == null) {
        try {
          const latestCalls = await sessionApi.latestToolCalls(sid);
          recordId = backgroundJobRecordId(row, latestCalls);
        } catch {
          recordId = null;
        }
      }
      if (recordId == null) {
        message.warning(
          intl.formatMessage({ id: 'chat.backgroundJob.recordNotFound' }),
        );
        return;
      }
      try {
        const job = await sessionApi.backgroundToolCall(sid, recordId);
        if (job?.jobId) {
          const rowSeq = String(row.seq ?? '');
          patchTimelineRows(sid, (item) =>
            String(item.seq ?? '') === rowSeq
              ? toBackgroundJobRow(item, job)
              : item,
          );
          queryClient.setQueryData<BackgroundJobLike[]>(
            tenantQueryKey(tenantId, 'session-background-jobs', sid),
            (previous) =>
              mergeBackgroundJobs(Array.isArray(previous) ? previous : [], [
                job,
              ]),
          );
        }
        message.success(intl.formatMessage({ id: 'chat.backgroundJob.moved' }));
        void invalidateRuntime();
      } catch (error) {
        void invalidateRuntime();
        message.warning(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.backgroundJob.moveConflict' }),
          ),
        );
      }
    },
    [
      activeSessionId,
      readOnly,
      patchTimelineRows,
      queryClient,
      tenantId,
      message,
      intl,
      invalidateRuntime,
    ],
  );

  const handleBackgroundAll = useCallback(async () => {
    const sid = activeSessionId;
    if (!sid || readOnly || backgroundingAll) return;
    setBackgroundingAll(true);
    try {
      const res = await sessionApi.backgroundSessionJobs(sid);
      const jobs: BackgroundJobLike[] = Array.isArray(res?.jobs)
        ? res.jobs
        : [];
      if (jobs.length) {
        const byCallId = new Map<string, BackgroundJobLike>();
        for (const job of jobs) {
          const callId = String(job?.callId || '');
          if (callId) byCallId.set(callId, job);
        }
        patchTimelineRows(sid, (item) => {
          if (rowKind(item) !== TIMELINE_KIND.TOOL) return item;
          const callId = String(item?.content?.callId || '');
          const job = callId ? byCallId.get(callId) : undefined;
          return job ? toBackgroundJobRow(item, job) : item;
        });
        queryClient.setQueryData<BackgroundJobLike[]>(
          tenantQueryKey(tenantId, 'session-background-jobs', sid),
          (previous) =>
            mergeBackgroundJobs(Array.isArray(previous) ? previous : [], jobs),
        );
        message.success(
          intl.formatMessage(
            { id: 'chat.backgroundJob.movedAllCount' },
            { count: jobs.length },
          ),
        );
      }
      void invalidateRuntime();
    } catch (error) {
      void invalidateRuntime();
      message.warning(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.backgroundJob.moveConflict' }),
        ),
      );
    } finally {
      setBackgroundingAll(false);
    }
  }, [
    activeSessionId,
    readOnly,
    backgroundingAll,
    patchTimelineRows,
    queryClient,
    tenantId,
    message,
    intl,
    invalidateRuntime,
  ]);

  const handleStopBackgroundJob = useCallback(
    async (jobId: string) => {
      const sid = activeSessionId;
      if (!sid || !jobId || readOnly || stoppingBackgroundJobIds[jobId]) {
        return;
      }
      setStoppingBackgroundJobIds((previous) => ({
        ...previous,
        [jobId]: true,
      }));
      try {
        await sessionApi.stopBackgroundJob(sid, jobId);
        queryClient.setQueryData<BackgroundJobLike[]>(
          tenantQueryKey(tenantId, 'session-background-jobs', sid),
          (previous) =>
            removeBackgroundJob(Array.isArray(previous) ? previous : [], jobId),
        );
        patchTimelineRows(sid, (item) => stopBackgroundJobRow(item, jobId));
        void invalidateRuntime();
      } catch (error) {
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-background-jobs', sid),
        });
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.backgroundJob.stopFailed' }),
          ),
        );
      } finally {
        setStoppingBackgroundJobIds((previous) => {
          const next = { ...previous };
          delete next[jobId];
          return next;
        });
      }
    },
    [
      activeSessionId,
      readOnly,
      stoppingBackgroundJobIds,
      queryClient,
      tenantId,
      patchTimelineRows,
      invalidateRuntime,
      message,
      intl,
    ],
  );

  const handleWithdrawPendingInput = useCallback(
    async (messageId: string) => {
      const sid = activeSessionId;
      if (!sid || !messageId || readOnly) return;
      try {
        const res = await sessionApi.withdrawQueue(sid, messageId);
        if (res?.result === INPUT_WITHDRAW_RESULT.ALREADY_CONSUMED) {
          message.warning(
            intl.formatMessage({
              id: 'chat.pendingInput.withdrawAlreadyRunning',
            }),
          );
        } else if (res?.result === INPUT_WITHDRAW_RESULT.NOT_FOUND) {
          message.warning(
            intl.formatMessage({ id: 'chat.pendingInput.withdrawNotFound' }),
          );
        }
        await refreshSessionQueries(sid);
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.pendingInput.withdrawFailed' }),
          ),
        );
        await refreshSessionQueries(sid);
      }
    },
    [activeSessionId, readOnly, message, intl, refreshSessionQueries],
  );

  const streamStatus = useRuntimeStream(activeSessionId, {
    onOpen: () => {
      clearFinishTimer();
      setStreamingDeltas({});
      void invalidateRuntime();
    },
    onEvent: (eventType, data) => {
      if (eventType === RUNTIME_EVENT.HEARTBEAT) return;
      if (
        data?.sessionId != null &&
        activeSessionId != null &&
        Number(data.sessionId) !== activeSessionId
      ) {
        return;
      }
      if (
        String(eventType).toLowerCase() === RUNTIME_EVENT.INPUT_MESSAGE_UPDATED
      ) {
        if (activeSessionId && data?.seq != null) {
          const seq = Number(data.seq);
          if (Number.isFinite(seq)) {
            patchTimelineRows(activeSessionId, (row) => {
              if (Number(row.seq) !== seq) return row;
              const content =
                row?.content && typeof row.content === 'object'
                  ? row.content
                  : {};
              return {
                ...row,
                content: {
                  ...content,
                  ...(typeof data.inputStatus === 'string'
                    ? { inputStatus: data.inputStatus }
                    : {}),
                  ...(typeof data.inputMode === 'string'
                    ? { mode: data.inputMode }
                    : {}),
                  ...(typeof data.messageId === 'string'
                    ? { messageId: data.messageId }
                    : {}),
                },
              };
            });
          }
        }
        scheduleRuntimeRefresh();
        return;
      }
      if (
        String(eventType).toLowerCase() === RUNTIME_EVENT.BACKGROUND_JOB_UPDATED
      ) {
        if (activeSessionId) {
          void queryClient.invalidateQueries({
            queryKey: tenantQueryKey(
              tenantId,
              'session-background-jobs',
              activeSessionId,
            ),
          });
        }
        scheduleRuntimeRefresh();
        return;
      }
      const compactionState = compactionStatusState(data);
      if (compactionState) {
        const seq = compactionSeq(data);
        if (seq != null) {
          setCompactionStreams((previous) =>
            applyCompactionStatus(previous, seq, compactionState),
          );
          if (compactionState !== COMPACTION_STATE.RUNNING) {
            scheduleRuntimeRefresh();
          }
        } else {
          scheduleRuntimeRefresh();
        }
        return;
      }
      if (isTerminalRunEvent(eventType, data)) {
        clearFinishTimer();
        const finishEpoch = finishEpochRef.current;
        setSending(false);
        void invalidateRuntime().finally(() => {
          if (finishEpoch !== finishEpochRef.current) return;
          finishClearTimerRef.current = window.setTimeout(() => {
            finishClearTimerRef.current = undefined;
            if (finishEpoch !== finishEpochRef.current) return;
            setStreamingDeltas((previous) => {
              if (!Object.keys(previous).length) return previous;
              return {};
            });
          }, TIMING.CHAT_FINISH_STREAM_FALLBACK_MS);
        });
        return;
      }
      if (data?.reasoningSubType === RUNTIME_SUBTYPE.SESSION_UPDATED) {
        if (activeSessionId) {
          void queryClient.invalidateQueries({
            queryKey: tenantQueryKey(
              tenantId,
              'session-detail',
              activeSessionId,
            ),
          });
        }
      }
      const delta = classifyStreamDelta(eventType, data);
      if (delta) {
        if (delta.kind === STREAM_DELTA_KIND.COMPACTION) {
          const seq = parseStreamKey(delta.key);
          if (seq != null) {
            setCompactionStreams((previous) =>
              appendCompactionStreamDelta(previous, seq, delta.text),
            );
          }
          return;
        }
        setStreamingDeltas((previous) =>
          appendStreamingDelta(previous, delta.key, delta.field, delta.text),
        );
        return;
      }
      scheduleRuntimeRefresh();
    },
  });

  useEffect(() => {
    setStreamingDeltas((previous) =>
      pruneStreamingDeltas(previous, timelineRows),
    );
  }, [timelineRows]);

  useEffect(() => {
    setCompactionStreams((previous) =>
      pruneCompactionStreams(previous, timelineRows),
    );
  }, [timelineRows]);

  useEffect(() => {
    setOptimisticMessages((previous) =>
      removeSettledOptimisticMessages(previous, timelineRows),
    );
  }, [timelineRows]);

  useEffect(() => {
    if (!instances.length) return;
    const exists =
      selectedInstanceId != null &&
      instances.some(
        (item: any) => Number(item.id) === Number(selectedInstanceId),
      );
    if (!exists) rememberSelectedInstance(instances[0].id);
  }, [instances, selectedInstanceId, rememberSelectedInstance]);

  useEffect(() => {
    if (refreshTimerRef.current) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = undefined;
    }
    sessionEpochRef.current += 1;
    historyRunIdRef.current = undefined;
    historyDraftRef.current = '';
    historyLoadingRef.current = false;
    clearFinishTimer();
    setStreamingDeltas({});
    setCompactionStreams({});
    setStoppingBackgroundJobIds({});
    setBackgroundingAll(false);
    setInput('');
    const previousAttachments = attachmentsRef.current;
    previousAttachments.forEach(releaseAttachmentPreview);
    setAttachments([]);
    const pendingSessionId = pendingSendSessionIdRef.current;
    const isPendingSendTarget =
      pendingSessionId != null && pendingSessionId === activeSession?.id;
    if (!isPendingSendTarget) {
      pendingSendSessionIdRef.current = undefined;
      sendTokenRef.current += 1;
      setSending(false);
    }
    if (!activeSession) {
      setRunMode(RUN_MODE.WRITE);
      setActiveInputMode('');
      setDeviceConnectionId(undefined);
      setModelRouteId(undefined);
      setReasoningEffort(undefined);
      return;
    }
    if (isPendingSendTarget) return;
    setRunMode((activeSession.runMode as RunMode) || RUN_MODE.WRITE);
    setActiveInputMode(activeSession.activeInputMode || '');
    setDeviceConnectionId(activeSession.deviceConnectionId ?? undefined);
    setModelRouteId(activeInstance?.modelRouteId ?? undefined);
    setReasoningEffort(undefined);
  }, [activeSession?.id]);

  useEffect(() => {
    if (modelRouteId != null) return;
    if (activeSession && activeInstance?.modelRouteId != null) {
      setModelRouteId(activeInstance.modelRouteId);
    }
  }, [activeSession, activeInstance?.modelRouteId, modelRouteId]);

  useEffect(() => {
    const routes = routesQuery.data;
    if (!routes?.length) return;
    const available = new Set(routes.map((route: any) => route.id));
    if (modelRouteId != null && available.has(modelRouteId)) return;
    const instanceRoute = activeInstance?.modelRouteId;
    const preferred =
      instanceRoute != null && available.has(instanceRoute)
        ? instanceRoute
        : routes[0]?.id;
    if (preferred != null) setModelRouteId(preferred);
  }, [routesQuery.data, activeInstance?.modelRouteId, modelRouteId]);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      if (finishClearTimerRef.current) {
        window.clearTimeout(finishClearTimerRef.current);
        finishClearTimerRef.current = undefined;
      }
      attachmentsRef.current.forEach(releaseAttachmentPreview);
    };
  }, []);

  const createSession = async (targetInstanceId?: number): Promise<any> => {
    const id = targetInstanceId || currentInstanceId || instances[0]?.id;
    if (!id) {
      message.warning(intl.formatMessage({ id: 'chat.noAgentsAvailable' }));
      return null;
    }
    try {
      const created = await sessionApi.create({
        agentInstanceId: id,
        title: intl.formatMessage({ id: 'chat.newSessionTitle' }),
        deviceConnectionId,
      });
      if (created?.id) {
        if (!activeSessionId) {
          try {
            if (runMode !== RUN_MODE.WRITE) {
              await sessionApi.updateRunMode(created.id, runMode);
            }
            if (activeInputMode) {
              await sessionApi.updateActiveInputMode(
                created.id,
                activeInputMode,
              );
            }
          } catch {
            // Persisting pre-session overrides is best-effort.
          }
        }
        const nextTab: OpenSessionTab = {
          id: created.id,
          title:
            created.title || intl.formatMessage({ id: 'chat.newSessionTitle' }),
          agentInstanceId: created.agentInstanceId ?? id,
        };
        const nextTabs = openTabs.some((tab) => tab.id === nextTab.id)
          ? openTabs
          : [...openTabs, nextTab];
        writeStoredSessionTabs(nextTabs);
        setOpenTabs(nextTabs);
        rememberActiveSession(nextTab.agentInstanceId, nextTab.id);
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-search'),
        });
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-detail', created.id),
        });
        rememberSelectedInstance(id);
        history.push(buildSessionPath(resolvedBasePath, created.id));
      }
      return created;
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.sessionCreateFailed' }),
        ),
      );
      return null;
    }
  };

  const handleSelectSession = (id: number) => {
    history.push(buildSessionPath(resolvedBasePath, id));
  };

  const handleCloseTab = (session: any) => {
    const closingInstanceId =
      session.agentInstanceId ??
      activeSession?.agentInstanceId ??
      currentInstanceId;
    const closedId = Number(session.id);
    const nextTabs = openTabs.filter((tab) => tab.id !== closedId);
    writeStoredSessionTabs(nextTabs);
    setOpenTabs(nextTabs);
    syncRememberedAfterTabRemoval(new Set([closedId]), nextTabs);
    if (closedId !== activeSessionId) return;
    if (closingInstanceId != null) {
      rememberSelectedInstance(Number(closingInstanceId));
    }
    const remainingTabs = nextTabs.filter(
      (tab) => String(tab.agentInstanceId) === String(closingInstanceId),
    );
    if (remainingTabs.length) {
      const target = remainingTabs[remainingTabs.length - 1];
      rememberActiveSession(Number(closingInstanceId), target.id);
      history.push(buildSessionPath(resolvedBasePath, target.id));
    } else {
      rememberActiveSession(Number(closingInstanceId), undefined);
      history.push(resolvedBasePath);
    }
  };

  const handleRenameSession = async (
    sessionId: number,
    title: string,
  ): Promise<boolean> => {
    try {
      const updated = await sessionApi.update(sessionId, title);
      const nextTitle = updated?.title || title;
      setOpenTabs((previous) =>
        previous.map((tab) =>
          tab.id === sessionId ? { ...tab, title: nextTitle } : tab,
        ),
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-search'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-detail', sessionId),
      });
      message.success(intl.formatMessage({ id: 'chat.renamed' }));
      return true;
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.renameFailed' })),
      );
      return false;
    }
  };

  const handleCloseSessionPermanent = async (
    session: any,
  ): Promise<boolean> => {
    try {
      const closedId = Number(session.id);
      await sessionApi.close(closedId);
      const nextTabs = openTabs.filter((tab) => tab.id !== closedId);
      writeStoredSessionTabs(nextTabs);
      setOpenTabs(nextTabs);
      syncRememberedAfterTabRemoval(new Set([closedId]), nextTabs);
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-search'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-detail', closedId),
      });
      message.success(intl.formatMessage({ id: 'chat.sessionClosed' }));
      if (closedId === activeSessionId) {
        const closingInstanceId =
          session.agentInstanceId ??
          activeSession?.agentInstanceId ??
          currentInstanceId;
        if (closingInstanceId != null) {
          rememberSelectedInstance(Number(closingInstanceId));
        }
        const remainingTabs = nextTabs.filter(
          (tab) => String(tab.agentInstanceId) === String(closingInstanceId),
        );
        if (remainingTabs.length) {
          const target = remainingTabs[remainingTabs.length - 1];
          rememberActiveSession(Number(closingInstanceId), target.id);
          history.push(buildSessionPath(resolvedBasePath, target.id));
        } else {
          rememberActiveSession(Number(closingInstanceId), undefined);
          history.push(resolvedBasePath);
        }
      }
      return true;
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.sessionCloseFailed' }),
        ),
      );
      return false;
    }
  };

  const handleBatchCloseSessions = async (ids: number[]): Promise<boolean> => {
    if (!ids.length) return false;
    try {
      await sessionApi.batchClose(ids);
      const idSet = new Set(ids.map(Number));
      const nextTabs = openTabs.filter((tab) => !idSet.has(Number(tab.id)));
      writeStoredSessionTabs(nextTabs);
      setOpenTabs(nextTabs);
      syncRememberedAfterTabRemoval(idSet, nextTabs);
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-search'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-detail'),
      });
      message.success(
        intl.formatMessage(
          { id: 'chat.batchCloseSuccess' },
          { count: ids.length },
        ),
      );
      if (activeSessionId && idSet.has(Number(activeSessionId))) {
        const closingInstanceId =
          activeSession?.agentInstanceId ?? currentInstanceId;
        if (closingInstanceId != null) {
          rememberSelectedInstance(Number(closingInstanceId));
        }
        const remainingTabs = nextTabs.filter(
          (tab) => String(tab.agentInstanceId) === String(closingInstanceId),
        );
        if (remainingTabs.length) {
          const target = remainingTabs[remainingTabs.length - 1];
          rememberActiveSession(Number(closingInstanceId), target.id);
          history.push(buildSessionPath(resolvedBasePath, target.id));
        } else {
          rememberActiveSession(Number(closingInstanceId), undefined);
          history.push(resolvedBasePath);
        }
      }
      return true;
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.batchCloseFailed' }),
        ),
      );
      return false;
    }
  };

  const handleInstanceChange = (nextId: number) => {
    rememberSelectedInstance(nextId);
    const targetTabs = openTabs.filter(
      (tab) => String(tab.agentInstanceId) === String(nextId),
    );
    if (!targetTabs.length) {
      history.push(resolvedBasePath);
      return;
    }
    const rememberedId = activeSessionByInstanceRef.current[String(nextId)];
    const target =
      targetTabs.find((tab) => Number(tab.id) === Number(rememberedId)) ||
      targetTabs[targetTabs.length - 1];
    rememberActiveSession(nextId, target.id);
    history.push(buildSessionPath(resolvedBasePath, target.id));
  };

  const handlePickFile = async (file: File) => {
    if (readOnly || sendBlocked) return;
    const validation = validateChatAttachment(file);
    if (validation === 'type') {
      message.warning(intl.formatMessage({ id: 'chat.attachmentTypeInvalid' }));
      return;
    }
    if (validation === 'size') {
      message.warning(intl.formatMessage({ id: 'chat.attachmentTooLarge' }));
      return;
    }
    setUploading(true);
    try {
      const result = await sessionApi.uploadFile(file);
      const previewUrl = URL.createObjectURL(file);
      setAttachments((previous) => [
        ...previous,
        {
          fileKey: result.fileKey,
          name: file.name || result.fileKey,
          contentType: result.contentType,
          previewUrl,
        },
      ]);
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.uploadFailed' })),
      );
    } finally {
      setUploading(false);
    }
  };

  const removeAttachment = (fileKey: string) => {
    const target = attachments.find((item) => item.fileKey === fileKey);
    releaseAttachmentPreview(target);
    setAttachments((previous) =>
      previous.filter((item) => item.fileKey !== fileKey),
    );
  };

  const send = async () => {
    if (sending || uploading || readOnly || sendBlocked) return;
    const text = input.trim();
    const pendingAttachments = attachments;
    if (!text && !pendingAttachments.length) return;
    if (text.length > CHAT_MESSAGE_MAX_LENGTH) {
      message.warning(intl.formatMessage({ id: 'chat.messageTooLong' }));
      return;
    }
    const requestInput = input;
    const sendToken = ++sendTokenRef.current;
    const optimisticId = `optimistic-${sendToken}`;
    const baselineSeq = highestTimelineSeq(timelineRowsRef.current) ?? 0;
    const optimisticAttachments = pendingAttachments.map((item) => ({
      fileKey: item.fileKey,
      contentType: item.contentType,
    }));
    let targetSessionId = activeSessionId;
    const restoreDraft = () => {
      setOptimisticMessages((previous) =>
        previous.filter((item) => item.id !== optimisticId),
      );
      const currentSessionId = activeSessionIdRef.current;
      const sameTarget =
        targetSessionId != null
          ? currentSessionId === targetSessionId
          : currentSessionId == null;
      if (!sameTarget) return;
      setInput((previous) => (previous ? previous : requestInput));
      setAttachments((previous) =>
        previous.length ? previous : pendingAttachments,
      );
    };
    clearFinishTimer();
    setSending(true);
    setStreamingDeltas({});
    setOptimisticMessages((previous) => [
      ...previous,
      {
        id: optimisticId,
        sessionId: targetSessionId,
        text,
        attachments: optimisticAttachments,
        baselineSeq,
        status: OPTIMISTIC_MESSAGE_STATUS.PENDING,
        createdAt: Date.now(),
      },
    ]);
    setInput('');
    setAttachments([]);
    try {
      if (!targetSessionId) {
        if (embeddedMode) {
          restoreDraft();
          return;
        }
        const created = await createSession(currentInstanceId);
        targetSessionId = created?.id;
        if (!targetSessionId) {
          restoreDraft();
          return;
        }
        setOptimisticMessages((previous) =>
          previous.map((item) =>
            item.id === optimisticId
              ? { ...item, sessionId: targetSessionId }
              : item,
          ),
        );
      }
      pendingSendSessionIdRef.current = targetSessionId;
      const result = await sessionApi.chat(targetSessionId, {
        message: text || undefined,
        modelRouteId,
        attachmentKeys: pendingAttachments.map((item) => item.fileKey),
        runMode,
        reasoningEffort: effectiveReasoning,
        deviceConnectionId,
      });
      setOptimisticMessages((previous) =>
        previous.map((item) => {
          if (item.id !== optimisticId) return item;
          const responseRunId = Number(result?.runId);
          const responseTimelineSeq = Number(result?.timelineSeq);
          return {
            ...item,
            sessionId: targetSessionId,
            status: OPTIMISTIC_MESSAGE_STATUS.ACCEPTED,
            runId:
              Number.isFinite(responseRunId) && responseRunId > 0
                ? responseRunId
                : item.runId,
            messageId:
              typeof result?.messageId === 'string' && result.messageId
                ? result.messageId
                : item.messageId,
            timelineSeq:
              Number.isFinite(responseTimelineSeq) && responseTimelineSeq > 0
                ? responseTimelineSeq
                : item.timelineSeq,
          };
        }),
      );
      pendingAttachments.forEach(releaseAttachmentPreview);
      historyRunIdRef.current = undefined;
      historyDraftRef.current = '';
      if (targetSessionId) refreshSessionQueries(targetSessionId);
    } catch (error) {
      restoreDraft();
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.messageSendFailed' }),
        ),
      );
    } finally {
      if (sendTokenRef.current === sendToken) {
        pendingSendSessionIdRef.current = undefined;
        setSending(false);
      }
    }
  };

  const stop = async () => {
    if (!activeSessionId || readOnly) return;
    try {
      await sessionApi.stop(activeSessionId);
      clearFinishTimer();
      setSending(false);
      setStreamingDeltas({});
      message.success(intl.formatMessage({ id: 'chat.stopped' }));
      void invalidateRuntime();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.actionFailed' })),
      );
    }
  };

  const updateSessionField = async (
    field: 'runMode' | 'activeInputMode' | 'deviceConnectionId',
    value: string | number | undefined,
  ) => {
    if (readOnly) return;
    if (!activeSessionId) {
      if (field === 'runMode') setRunMode(value as RunMode);
      else if (field === 'activeInputMode')
        setActiveInputMode(String(value || ''));
      else setDeviceConnectionId(value as number | undefined);
      return;
    }
    try {
      if (field === 'runMode') {
        const next = value as RunMode;
        await sessionApi.updateRunMode(activeSessionId, next);
        setRunMode(next);
        message.success(intl.formatMessage({ id: 'chat.runModeUpdated' }));
      } else if (field === 'activeInputMode') {
        const next = String(value || '');
        await sessionApi.updateActiveInputMode(activeSessionId, next || null);
        setActiveInputMode(next);
        message.success(intl.formatMessage({ id: 'chat.inputModeUpdated' }));
      } else {
        const next = value as number | undefined;
        await sessionApi.updateDeviceConnection(activeSessionId, next ?? null);
        setDeviceConnectionId(next);
        message.success(intl.formatMessage({ id: 'chat.deviceUpdated' }));
      }
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(tenantId, 'session-detail', activeSessionId),
      });
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.actionFailed' })),
      );
    }
  };

  const loadHistory = async (direction: 'prev' | 'next') => {
    const sessionId = activeSessionIdRef.current;
    if (!sessionId || historyLoadingRef.current || sending || readOnly) return;
    historyLoadingRef.current = true;
    const epoch = sessionEpochRef.current;
    const currentRunId = historyRunIdRef.current;
    try {
      const result: any = await sessionApi.messageHistory(
        sessionId,
        direction,
        currentRunId,
      );
      if (
        epoch !== sessionEpochRef.current ||
        activeSessionIdRef.current !== sessionId
      )
        return;
      if (direction === 'prev') {
        if (result?.userMessage != null) {
          if (currentRunId == null) historyDraftRef.current = inputRef.current;
          historyRunIdRef.current = result.runId ?? undefined;
          setInput(String(result.userMessage));
        }
      } else if (result?.userMessage != null) {
        historyRunIdRef.current = result.runId ?? undefined;
        setInput(String(result.userMessage));
      } else {
        historyRunIdRef.current = undefined;
        setInput(historyDraftRef.current);
        historyDraftRef.current = '';
      }
    } catch {
      // History navigation is best-effort.
    } finally {
      historyLoadingRef.current = false;
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (!readOnly && !sendBlocked) void send();
      return;
    }
    if (event.nativeEvent.isComposing || event.shiftKey) return;
    if (!activeSessionId) return;
    if (event.key === 'ArrowUp') {
      if (sending || readOnly) return;
      if (
        !isHistoryUpNavigationAllowed(
          input,
          event.currentTarget.selectionStart,
          event.currentTarget.selectionEnd,
        )
      ) {
        return;
      }
      event.preventDefault();
      void loadHistory('prev');
      return;
    }
    if (event.key === 'ArrowDown') {
      if (historyRunIdRef.current == null || sending || readOnly) return;
      event.preventDefault();
      void loadHistory('next');
    }
  };

  const toggleObsTab = (tab: ObsTab) => {
    if (obsTabs.includes(tab)) {
      if (obsActiveTab === tab) {
        const next = obsTabs.filter((item) => item !== tab);
        setObsTabs(next);
        if (next.length) setObsActiveTab(next[next.length - 1]);
      } else {
        setObsActiveTab(tab);
      }
      return;
    }
    setObsTabs([...obsTabs, tab]);
    setObsActiveTab(tab);
  };

  const closeObsTab = (tab: ObsTab) => {
    const next = obsTabs.filter((item) => item !== tab);
    setObsTabs(next);
    if (obsActiveTab === tab) {
      setObsActiveTab(next.length ? next[next.length - 1] : 'usage');
    }
  };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = dockWidth;
    let latestWidth = startWidth;
    const onMove = (moveEvent: PointerEvent) => {
      const next = clampDockWidth(
        startWidth + (startX - moveEvent.clientX),
        window.innerWidth,
      );
      latestWidth = next;
      setDockWidth(next);
    };
    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      try {
        window.localStorage.setItem(
          UI_STORAGE_KEYS.DOCK_WIDTH,
          String(Math.round(latestWidth)),
        );
      } catch {
        // Ignore unavailable storage.
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const modelOptions: SelectOption[] = (routesQuery.data || []).map(
    (route: any) => ({
      value: route.id,
      label: route.providerName
        ? `${route.providerName} / ${route.modelName || `#${route.id}`}`
        : route.modelName || `#${route.id}`,
    }),
  );
  const reasoningOptions: SelectOption[] = reasoningLevels.map((level: any) => {
    const label = intl.formatMessage({
      id:
        REASONING_LEVEL_LABEL_KEYS[level.value] || REASONING_DEFAULT_LABEL_KEY,
    });
    return {
      value: level.value,
      label:
        level.feasible === false
          ? `${label} · ${intl.formatMessage({ id: 'chat.reasoningInfeasible' })}`
          : label,
      disabled: level.feasible === false,
    };
  });
  const deviceOptions: SelectOption[] = [
    {
      value: CHAT_DEVICE_AUTO_VALUE,
      label: intl.formatMessage({ id: 'chat.deviceAuto' }),
    },
    ...(devicesQuery.data || []).map((device: any) => ({
      value: device.id,
      label: `${device.name || `#${device.id}`} · ${intl.formatMessage({
        id: device.online ? 'chat.deviceOnline' : 'chat.deviceOffline',
      })}`,
    })),
  ];
  const contextPercentValue =
    contextPercent(
      usageForRingQuery.data?.latestPromptTokens,
      maxInputTokens,
    ) || 0;
  const hasDock =
    !embeddedMode && !minimal && obsTabs.length > 0 && Boolean(activeSessionId);
  const showInlineDock = hasDock && !compactDock;
  const showDockDrawer = hasDock && compactDock;
  const instanceSubtitles = useMemo(() => {
    const map: Record<number, string> = {};
    for (const inst of instances) {
      const route = routesQuery.data?.find(
        (item: any) => item.id === inst.modelRouteId,
      );
      const scope = intl.formatMessage({
        id: `instances.scope.${inst.ownerScope || 'USER'}`,
      });
      map[inst.id] = intl.formatMessage(
        { id: 'chat.instanceSubtitle' },
        {
          scope,
          model:
            route?.modelName ||
            inst.businessType ||
            intl.formatMessage({ id: 'chat.noModelConfigured' }),
        },
      );
    }
    return map;
  }, [instances, routesQuery.data, intl]);
  const currentTabs = useMemo(
    () =>
      openTabs.filter(
        (tab) => String(tab.agentInstanceId) === String(currentInstanceId),
      ),
    [openTabs, currentInstanceId],
  );
  const showEmptyCanvas =
    !activeSessionId ||
    (!timelineLoading && !visibleRows.length && !streamingActive);
  const composerElement = (
    <ChatComposer
      input={input}
      onInputChange={setInput}
      onKeyDown={handleComposerKeyDown}
      attachments={attachments}
      uploading={uploading}
      onPickFile={(file) => void handlePickFile(file)}
      onRemoveAttachment={removeAttachment}
      modelRouteId={modelRouteId}
      modelOptions={modelOptions}
      onModelChange={(value) => {
        setModelRouteId(value);
        setReasoningEffort(undefined);
      }}
      reasoningSupported={Boolean(reasoningQuery.data?.supported)}
      reasoningPending={Boolean(activeSessionId && reasoningQuery.isLoading)}
      reasoningRunning={Boolean(reasoningQuery.data?.running)}
      reasoningEffort={effectiveReasoning}
      reasoningOptions={reasoningOptions}
      onReasoningChange={(value) => setReasoningEffort(value || undefined)}
      runMode={runMode}
      onRunModeChange={(value) => void updateSessionField('runMode', value)}
      activeInputMode={activeInputMode}
      effectiveActiveInputMode={effectiveActiveInputMode}
      onActiveInputModeChange={(value) =>
        void updateSessionField('activeInputMode', value)
      }
      deviceConnectionId={deviceConnectionId}
      deviceOptions={deviceOptions}
      onDeviceConnectionChange={(value) =>
        void updateSessionField('deviceConnectionId', value)
      }
      readOnly={readOnly}
      sendBlocked={sendBlocked}
      sending={sending}
      running={runtimeRunning}
      streaming={streamingActive}
      onSend={() => void send()}
      onStop={() => void stop()}
    />
  );

  useEffect(() => {
    onSseStatusChange?.(streamStatus === SSE_STATUS.OPEN);
  }, [streamStatus, onSseStatusChange]);

  return (
    <div
      className={`chat-page${trainingMode ? ' chat-page-training' : ''}${embedded ? ' chat-page-embedded' : ''}${minimal ? ' chat-page-minimal' : ''}`}
    >
      {minimal && !activeSessionId ? (
        <div className="chat-minimal-topbar">
          <span className="chat-minimal-brand">
            <RobotOutlined />
            {intl.formatMessage({ id: 'chat.liteTitle' })}
          </span>
          <Button
            size="small"
            icon={<DesktopOutlined />}
            onClick={() => history.push(CHAT_SURFACE_BASE_PATH.console)}
          >
            {intl.formatMessage({ id: 'chat.liteConsole' })}
          </Button>
        </div>
      ) : null}
      {!embeddedMode ? (
        <SessionStrip
          instances={instances}
          sessions={currentTabs}
          activeSessionId={activeSessionId}
          activeInstanceId={currentInstanceId}
          instanceSubtitles={instanceSubtitles}
          loadingInstances={instancesQuery.isLoading}
          loadingSessions={false}
          onInstanceChange={handleInstanceChange}
          onSelectSession={handleSelectSession}
          onCloseSession={handleCloseTab}
          onRenameSession={handleRenameSession}
          onCloseSessionPermanent={handleCloseSessionPermanent}
          onBatchCloseSessions={handleBatchCloseSessions}
          onNewSession={() => void createSession(currentInstanceId)}
          onManageInstances={() => history.push(ROUTES.INSTANCES)}
          onCreateInstance={() => history.push(`${ROUTES.INSTANCES}?create=1`)}
        />
      ) : null}
      <div className="chat-workspace">
        <div className="chat-main">
          <div className={`chat-layout ${showInlineDock ? 'with-dock' : ''}`}>
            <section className="chat-card">
              {activeSessionId && !trainingMode ? (
                <div className="chat-card-head">
                  {backgroundableCount > 0 ? (
                    <button
                      type="button"
                      className="chat-background-all-btn"
                      disabled={readOnly || backgroundingAll}
                      onClick={() => void handleBackgroundAll()}
                      title={intl.formatMessage({
                        id: 'chat.backgroundJob.moveAllHint',
                      })}
                    >
                      {backgroundingAll ? (
                        <LoadingOutlined spin />
                      ) : (
                        <ExportOutlined />
                      )}
                      <span>
                        {intl.formatMessage(
                          { id: 'chat.backgroundJob.moveAll' },
                          { count: backgroundableCount },
                        )}
                      </span>
                    </button>
                  ) : null}
                  {streamStatus === SSE_STATUS.RECONNECTING ? (
                    <span className="sse-status">
                      <Spin size="small" />
                      {intl.formatMessage({ id: 'chat.sseReconnecting' })}
                    </span>
                  ) : null}
                  {!minimal ? (
                    <>
                      <button
                        type="button"
                        className={`head-icon-btn ${
                          obsActiveTab === 'tools' && obsTabs.includes('tools')
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => toggleObsTab('tools')}
                        title={intl.formatMessage({ id: 'chat.toolsTab' })}
                        aria-label={intl.formatMessage({ id: 'chat.toolsTab' })}
                      >
                        <ToolOutlined />
                      </button>
                      <button
                        type="button"
                        className={`head-icon-btn ${
                          obsActiveTab === 'usage' && obsTabs.includes('usage')
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => toggleObsTab('usage')}
                        title={intl.formatMessage({ id: 'chat.usageTab' })}
                        aria-label={intl.formatMessage({ id: 'chat.usageTab' })}
                      >
                        <BarChartOutlined />
                      </button>
                      <button
                        type="button"
                        className={`head-icon-btn ${
                          obsActiveTab === 'auth' && obsTabs.includes('auth')
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => toggleObsTab('auth')}
                        title={intl.formatMessage({ id: 'chat.authorizedTab' })}
                        aria-label={intl.formatMessage({
                          id: 'chat.authorizedTab',
                        })}
                      >
                        <KeyOutlined />
                      </button>
                      <button
                        type="button"
                        className={`head-icon-btn ${
                          obsActiveTab === 'runs' && obsTabs.includes('runs')
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => toggleObsTab('runs')}
                        title={intl.formatMessage({ id: 'chat.runsTab' })}
                        aria-label={intl.formatMessage({ id: 'chat.runsTab' })}
                      >
                        <HistoryOutlined />
                      </button>
                      <button
                        type="button"
                        className={`ctx-meter-btn ${
                          obsActiveTab === 'context' &&
                          obsTabs.includes('context')
                            ? 'active'
                            : ''
                        }`}
                        onClick={() => toggleObsTab('context')}
                        title={intl.formatMessage({ id: 'chat.contextTab' })}
                        aria-label={intl.formatMessage({
                          id: 'chat.contextTab',
                        })}
                      >
                        {contextRing(contextPercentValue)}
                        <span>
                          {formatTokens(
                            usageForRingQuery.data?.latestPromptTokens,
                          )}
                        </span>
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}
              {showEmptyCanvas ? (
                <div className="chat-canvas">
                  <div className="chat-empty">
                    <div className="chat-empty-inner">
                      <div className="chat-watermark">
                        {intl.formatMessage({ id: 'chat.watermark' })}
                      </div>
                      <h1>{intl.formatMessage({ id: 'chat.welcomeTitle' })}</h1>
                      <p>
                        {intl.formatMessage({
                          id: activeSessionId
                            ? 'chat.emptyThread'
                            : 'chat.welcomeSubtitle',
                        })}
                      </p>
                      <div className="composer-wrap">{composerElement}</div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div
                    className={`timeline-with-dock ${
                      runningBackgroundJobs.length ? 'has-background-dock' : ''
                    }`}
                  >
                    <Timeline
                      sessionId={activeSessionId}
                      rows={visibleRows}
                      streaming={streamingDeltas}
                      instanceName={activeInstance?.name}
                      modelName={selectedRoute?.modelName}
                      loading={timelineLoading}
                      hasEarlier={Boolean(timelineQuery.hasNextPage)}
                      loadingEarlier={timelineQuery.isFetchingNextPage}
                      onLoadEarlier={() => void timelineQuery.fetchNextPage()}
                      onBackgroundTool={
                        readOnly ? undefined : handleBackgroundTool
                      }
                      onStopBackgroundJob={
                        readOnly ? undefined : handleStopBackgroundJob
                      }
                      onWithdrawPendingInput={
                        readOnly ? undefined : handleWithdrawPendingInput
                      }
                      stoppingBackgroundJobIds={stoppingBackgroundJobIds}
                    />
                    <BackgroundJobDock
                      jobs={runningBackgroundJobs}
                      stoppingJobIds={stoppingBackgroundJobIds}
                      onStop={readOnly ? undefined : handleStopBackgroundJob}
                    />
                  </div>
                  {activeSessionId ? (
                    <PendingActions
                      sessionId={activeSessionId}
                      disabled={readOnly}
                      onResolved={invalidateRuntime}
                    />
                  ) : null}
                  {composerElement}
                </>
              )}
            </section>
            {showInlineDock ? (
              <>
                <div className="obs-resizer" onPointerDown={startResize}>
                  <span />
                </div>
                <ObservabilityDock
                  sessionId={activeSessionId as number}
                  tabs={obsTabs}
                  activeTab={obsActiveTab}
                  width={dockWidth}
                  maxInputTokens={maxInputTokens}
                  onTabChange={setObsActiveTab}
                  onCloseTab={closeObsTab}
                  onCloseAll={() => setObsTabs([])}
                />
              </>
            ) : null}
          </div>
        </div>
      </div>
      {showDockDrawer ? (
        <Drawer
          open
          placement="right"
          closable={false}
          width={DOCK_LAYOUT.COMPACT_DRAWER_WIDTH}
          rootClassName="chat-dock-drawer"
          onClose={() => setObsTabs([])}
          styles={{ body: { padding: 0, overflow: 'hidden', height: '100%' } }}
          destroyOnHidden
        >
          <ObservabilityDock
            sessionId={activeSessionId as number}
            tabs={obsTabs}
            activeTab={obsActiveTab}
            width={DOCK_LAYOUT.COMPACT_DRAWER_WIDTH}
            maxInputTokens={maxInputTokens}
            onTabChange={setObsActiveTab}
            onCloseTab={closeObsTab}
            onCloseAll={() => setObsTabs([])}
          />
        </Drawer>
      ) : null}
    </div>
  );
}
