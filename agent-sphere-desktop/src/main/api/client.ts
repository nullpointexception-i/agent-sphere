import type { SettingsStore } from '../config/settings';
import type { ArtifactUploadResult, LocalToolManifest, LocalToolResult } from '../tools/types';
import type {
  ApprovalDecisionEntry,
  ApprovalRecord,
  BrowserBookmark,
  BrowserHistoryEntry,
  BrowserHistoryUploadEntry,
  BrowserHistoryUploadResult,
  CreateApprovalRequest,
  HeartbeatRequest,
  DeviceHeartbeatRequest,
  DeviceInfo,
  LocalTaskPayload,
  LocalTaskSummary,
  DeviceConnectionInfo,
  StreamEvent,
  TaskAckResponse,
} from './contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`AgentSphere API ${status}: ${body.slice(0, 300)}`);
    this.name = 'ApiError';
  }
}

export class LocalApiClient {
  constructor(private readonly settings: SettingsStore) {}

  private baseUrl(): string {
    return this.settings.get().serverUrl.replace(/\/+$/, '');
  }

  private headers(json = false, deviceApi = false): Record<string, string> {
    const token = deviceApi
      ? this.settings.getDeviceToken()
      : this.settings.getConnectionToken();
    const connectionId = this.settings.getConnectionId();
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (!deviceApi && connectionId) {
      headers['X-AgentSphere-Connection'] = String(connectionId);
    }
    if (json) headers['Content-Type'] = 'application/json';
    return headers;
  }

  async request<T>(
    path: string,
    init: RequestInit = {},
    timeoutMs = 30_000,
    deviceApi = false,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl()}/api/v1${path}`, {
      ...init,
      headers: {
        ...this.headers(Boolean(init.body), deviceApi),
        ...(init.headers ?? {}),
      },
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new ApiError(response.status, await response.text());
    }
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    if (!text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }

  getDeviceConnection(): Promise<DeviceConnectionInfo> {
    return this.request<DeviceConnectionInfo>('/devices/me', {}, 15_000);
  }

  heartbeat(body: HeartbeatRequest): Promise<DeviceConnectionInfo> {
    return this.request<DeviceConnectionInfo>('/devices/me/heartbeat', {
      method: 'POST',
      body: JSON.stringify(body),
    }, 10_000);
  }

  deviceHeartbeat(body: DeviceHeartbeatRequest): Promise<DeviceInfo> {
    return this.request<DeviceInfo>('/device-api/heartbeat', {
      method: 'POST',
      body: JSON.stringify(body),
    }, 10_000, true);
  }

  registerTools(tools: LocalToolManifest[]): Promise<LocalToolManifest[]> {
    return this.request<LocalToolManifest[]>('/devices/me/tools', {
      method: 'PUT',
      body: JSON.stringify(tools),
    }, 15_000);
  }

  createApproval(body: CreateApprovalRequest): Promise<ApprovalRecord> {
    return this.request<ApprovalRecord>('/devices/me/approvals', {
      method: 'POST',
      body: JSON.stringify(body),
    }, 15_000);
  }

  decideApproval(
    approvalId: string,
    decisions: ApprovalDecisionEntry[],
    status: string,
  ): Promise<ApprovalRecord> {
    return this.request<ApprovalRecord>(
      `/devices/me/approvals/${encodeURIComponent(approvalId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decisions, status }),
      },
      15_000,
    );
  }

  approvalStatus(approvalId: string): Promise<ApprovalRecord> {
    return this.request<ApprovalRecord>(
      `/devices/me/approvals/${encodeURIComponent(approvalId)}`,
      { method: 'GET' },
      10_000,
    );
  }

  toolCallback(result: LocalToolResult): Promise<void> {
    return this.request<void>('/devices/me/tools/callback', {
      method: 'POST',
      body: JSON.stringify(result),
    }, 15_000);
  }

  uploadArtifact(
    base64: string,
    contentType: string,
    fileName: string,
  ): Promise<ArtifactUploadResult> {
    return this.request<ArtifactUploadResult>('/devices/me/artifacts', {
      method: 'POST',
      body: JSON.stringify({ base64, contentType, fileName }),
    }, 60_000);
  }

  browserCallback(body: Record<string, unknown>): Promise<void> {
    return this.request<void>('/devices/me/browser/callback', {
      method: 'POST',
      body: JSON.stringify(body),
    }, 15_000);
  }

  browserScreenshot(base64: string, contentType: string): Promise<{ fileKey: string }> {
    return this.request<{ fileKey: string }>('/devices/me/browser/screenshot', {
      method: 'POST',
      body: JSON.stringify({ base64, contentType }),
    }, 60_000);
  }

  uploadHistory(entries: BrowserHistoryUploadEntry[]): Promise<BrowserHistoryUploadResult> {
    return this.request<BrowserHistoryUploadResult>('/devices/me/browser/history/batch', {
      method: 'POST',
      body: JSON.stringify({ entries }),
    }, 15_000);
  }

  listHistory(query: { keyword?: string; deviceId?: number; limit?: number } = {}): Promise<BrowserHistoryEntry[]> {
    const params = new URLSearchParams();
    if (query.keyword) params.set('keyword', query.keyword);
    if (query.deviceId != null) params.set('deviceId', String(query.deviceId));
    if (query.limit != null) params.set('limit', String(query.limit));
    const qs = params.toString();
    return this.request<BrowserHistoryEntry[]>(`/devices/me/browser/history${qs ? `?${qs}` : ''}`);
  }

  deleteHistory(clientEntryId: string): Promise<void> {
    return this.request<void>(`/devices/me/browser/history/${encodeURIComponent(clientEntryId)}`, {
      method: 'DELETE',
    });
  }

  clearHistory(beforeVisitedAt?: number): Promise<number> {
    const qs = beforeVisitedAt != null ? `?beforeVisitedAt=${beforeVisitedAt}` : '';
    return this.request<number>(`/devices/me/browser/history${qs}`, { method: 'DELETE' });
  }

  listBookmarks(query: { keyword?: string; folder?: string } = {}): Promise<BrowserBookmark[]> {
    const params = new URLSearchParams();
    if (query.keyword) params.set('keyword', query.keyword);
    if (query.folder) params.set('folder', query.folder);
    const qs = params.toString();
    return this.request<BrowserBookmark[]>(`/devices/me/browser/bookmarks${qs ? `?${qs}` : ''}`);
  }

  saveBookmark(entry: Partial<BrowserBookmark>): Promise<BrowserBookmark> {
    return this.request<BrowserBookmark>('/devices/me/browser/bookmarks', {
      method: 'POST',
      body: JSON.stringify(entry),
    }, 15_000);
  }

  deleteBookmark(clientBookmarkId: string): Promise<void> {
    return this.request<void>(`/devices/me/browser/bookmarks/${encodeURIComponent(clientBookmarkId)}`, {
      method: 'DELETE',
    });
  }

  async streamBrowser(
    onEvent: (event: StreamEvent) => void,
    signal: AbortSignal,
    deviceId: string,
    deviceName: string,
    version: string,
    onOpen?: () => void,
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl()}/api/v1/devices/me/browser/stream`, {
      headers: {
        ...this.headers(),
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
        'X-Device-Id': deviceId,
        'X-Device-Name': encodeURIComponent(deviceName),
        'X-Extension-Version': version,
      },
      signal,
    });
    if (!response.ok) {
      throw new ApiError(response.status, await response.text());
    }
    onOpen?.();
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Browser stream is not readable');
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const part of parts) {
        const dataLines: string[] = [];
        for (const line of part.split('\n')) {
          if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) continue;
        const payload = dataLines.join('\n');
        if (!payload.startsWith('{')) continue;
        try {
          onEvent(JSON.parse(payload) as StreamEvent);
        } catch {
          // ignore malformed frames
        }
      }
    }
  }

  listTasks(statuses: string[]): Promise<LocalTaskSummary[]> {
    const query = statuses
      .map((status) => `status=${encodeURIComponent(status)}`)
      .join('&');
    return this.request<LocalTaskSummary[]>(
      `/devices/me/tasks${query ? `?${query}` : ''}`,
      {},
      15_000,
    );
  }

  ack(taskId: number): Promise<TaskAckResponse> {
    return this.request<TaskAckResponse>(
      `/devices/me/tasks/${taskId}/ack`,
      { method: 'POST', body: JSON.stringify({}) },
      20_000,
    );
  }

  chunk(
    taskId: number,
    leaseToken: string,
    seq: number,
    phase: 'reply' | 'thinking',
    delta: string,
  ): Promise<void> {
    return this.request<void>(`/devices/me/tasks/${taskId}/chunk`, {
      method: 'POST',
      body: JSON.stringify({ leaseToken, seq, phase, delta }),
    }, 15_000);
  }

  complete(
    taskId: number,
    leaseToken: string,
    body: { text: string; sessionRef?: string },
  ): Promise<void> {
    return this.request<void>(`/devices/me/tasks/${taskId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ ...body, leaseToken }),
    }, 30_000);
  }

  fail(
    taskId: number,
    leaseToken: string,
    errorCode: string,
    errorMessage: string,
  ): Promise<void> {
    return this.request<void>(`/devices/me/tasks/${taskId}/fail`, {
      method: 'POST',
      body: JSON.stringify({ leaseToken, errorCode, errorMessage }),
    }, 15_000);
  }

  async streamTasks(
    onEvent: (event: StreamEvent) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl()}/api/v1/devices/me/stream`, {
      headers: {
        ...this.headers(),
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
      signal,
    });
    if (!response.ok) {
      throw new ApiError(response.status, await response.text());
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error('SSE stream is not readable');

    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const part of parts) {
        const dataLines: string[] = [];
        for (const line of part.split('\n')) {
          if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length === 0) continue;
        try {
          onEvent(JSON.parse(dataLines.join('\n')) as StreamEvent);
        } catch {
          // Ignore malformed frames; the next REST catch-up recovers state.
        }
      }
    }
  }
}

export type { LocalTaskPayload };
