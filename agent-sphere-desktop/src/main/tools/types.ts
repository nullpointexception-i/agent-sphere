export type LocalToolRisk = 'READ' | 'WRITE' | 'CRITICAL';

export interface LocalToolManifest {
  /** Internal name without the `local_` prefix, e.g. shell. */
  name: string;
  version: string;
  displayName: string;
  description: string;
  risk: LocalToolRisk;
  platforms: string[];
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  requirements?: Record<string, unknown>;
  enabled: boolean;
  async?: boolean;
  maxTimeoutSec?: number;
}

export interface LocalToolCall {
  commandId: string;
  runId: number;
  /** Agent run id (approvals/timeline); runId stays the local-tool-run row id. */
  agentRunId?: number;
  sessionId?: number;
  callId?: string;
  connectionId: number;
  toolName: string;
  argumentsJson: string;
  timeoutSec: number;
  async: boolean;
}

export interface LocalToolResult {
  commandId: string;
  runId: number;
  status: 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'RUNNING';
  summary?: string;
  resultJson?: string;
  errorCode?: string;
  errorMessage?: string;
  jobId?: string;
  progress?: number;
}

export interface ArtifactUploadResult {
  fileKey: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
}

import type { LocalArtifactRegistry } from './artifacts';
import type { LocalJobRegistry } from './jobs';

export interface LocalToolContext {
  workspaceRoot: string;
  /** Set once the user explicitly approved this call; approval itself counts as activity. */
  allowActiveInput?: boolean;
  /** Aborted when the backend cancels/stops this tool run. */
  signal?: AbortSignal;
  allowedCommands: string[];
  allowedApps: string[];
  timeoutSec: number;
  artifacts: LocalArtifactRegistry;
  jobs: LocalJobRegistry;
  ffmpegPath?: string;
  ffprobePath?: string;
  minimaxApiBase?: string;
  minimaxVideoModel?: string;
  minimaxApiKey?: string;
  uploadArtifact: (
    base64: string,
    contentType: string,
    fileName: string,
  ) => Promise<ArtifactUploadResult>;
  /** Report that a running foreground call has been promoted to a session background job. */
  notifyBackgrounded?: (summary: string) => Promise<void>;
}
