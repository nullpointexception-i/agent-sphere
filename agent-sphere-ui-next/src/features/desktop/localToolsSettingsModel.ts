import type {
  DesktopBridgeLocalTools,
  DesktopBridgeSettings,
} from '@/utils/desktopBridge';

export const BYTES_PER_MB = 1024 * 1024;

export const LOCAL_TOOLS_DEFAULTS = {
  timeoutSec: 60,
  artifactTtlHours: 168,
  maxArtifacts: 200,
  maxArtifactMb: 2048,
  rateLimitPerMinute: 60,
  maxConcurrentJobs: 2,
} as const;

export const LOCAL_TOOLS_LIMITS = {
  deviceNameMaxLength: 128,
  timeoutMin: 1,
  timeoutMax: 300,
  rateMin: 1,
  rateMax: 600,
  jobsMin: 1,
  jobsMax: 8,
  ttlMin: 1,
  ttlMax: 8760,
  maxArtifactsMin: 1,
  maxArtifactsMax: 5000,
  maxArtifactMbMin: 1,
  maxArtifactMbMax: 1048576,
} as const;

export interface LocalToolsFormValues {
  deviceName?: string;
  enabled: boolean;
  shellEnabled: boolean;
  computerEnabled: boolean;
  mediaEnabled: boolean;
  workspaceRoot?: string;
  allowedCommands?: string[];
  allowedApps?: string[];
  timeoutSec?: number;
  ffmpegPath?: string;
  ffprobePath?: string;
  minimaxApiBase?: string;
  minimaxVideoModel?: string;
  minimaxVoice?: string;
  artifactTtlHours?: number;
  maxArtifacts?: number;
  maxArtifactMb?: number;
  rateLimitPerMinute?: number;
  maxConcurrentJobs?: number;
}

export function toLocalToolsFormValues(
  settings: DesktopBridgeSettings | null,
): LocalToolsFormValues {
  const config: DesktopBridgeLocalTools = settings?.localTools ?? {
    enabled: false,
    shellEnabled: false,
  };
  return {
    deviceName: settings?.deviceName ?? '',
    enabled: config.enabled,
    shellEnabled: config.shellEnabled,
    computerEnabled: config.computerEnabled ?? false,
    mediaEnabled: config.mediaEnabled ?? false,
    workspaceRoot: config.workspaceRoot ?? '',
    allowedCommands: config.allowedCommands ?? [],
    allowedApps: config.allowedApps ?? [],
    timeoutSec: config.timeoutSec ?? LOCAL_TOOLS_DEFAULTS.timeoutSec,
    ffmpegPath: config.ffmpegPath ?? '',
    ffprobePath: config.ffprobePath ?? '',
    minimaxApiBase: config.minimaxApiBase ?? '',
    minimaxVideoModel: config.minimaxVideoModel ?? '',
    minimaxVoice: config.minimaxVoice ?? '',
    artifactTtlHours:
      config.artifactTtlHours ?? LOCAL_TOOLS_DEFAULTS.artifactTtlHours,
    maxArtifacts: config.maxArtifacts ?? LOCAL_TOOLS_DEFAULTS.maxArtifacts,
    maxArtifactMb: Math.round(
      (config.maxArtifactBytes ??
        LOCAL_TOOLS_DEFAULTS.maxArtifactMb * BYTES_PER_MB) / BYTES_PER_MB,
    ),
    rateLimitPerMinute:
      config.rateLimitPerMinute ?? LOCAL_TOOLS_DEFAULTS.rateLimitPerMinute,
    maxConcurrentJobs:
      config.maxConcurrentJobs ?? LOCAL_TOOLS_DEFAULTS.maxConcurrentJobs,
  };
}

export function toLocalToolsPatch(values: LocalToolsFormValues): {
  localTools: DesktopBridgeLocalTools;
  deviceName?: string;
} {
  const localTools: DesktopBridgeLocalTools = {
    enabled: values.enabled,
    shellEnabled: values.shellEnabled,
    computerEnabled: values.computerEnabled,
    mediaEnabled: values.mediaEnabled,
    workspaceRoot: values.workspaceRoot?.trim() ?? '',
    allowedCommands: values.allowedCommands ?? [],
    allowedApps: values.allowedApps ?? [],
    timeoutSec: values.timeoutSec ?? LOCAL_TOOLS_DEFAULTS.timeoutSec,
    ffmpegPath: values.ffmpegPath?.trim() ?? '',
    ffprobePath: values.ffprobePath?.trim() ?? '',
    minimaxApiBase: values.minimaxApiBase?.trim() ?? '',
    minimaxVideoModel: values.minimaxVideoModel?.trim() ?? '',
    minimaxVoice: values.minimaxVoice?.trim() ?? '',
    artifactTtlHours:
      values.artifactTtlHours ?? LOCAL_TOOLS_DEFAULTS.artifactTtlHours,
    maxArtifacts: values.maxArtifacts ?? LOCAL_TOOLS_DEFAULTS.maxArtifacts,
    maxArtifactBytes: Math.max(
      BYTES_PER_MB,
      Math.round(
        (values.maxArtifactMb ?? LOCAL_TOOLS_DEFAULTS.maxArtifactMb) *
          BYTES_PER_MB,
      ),
    ),
    rateLimitPerMinute:
      values.rateLimitPerMinute ?? LOCAL_TOOLS_DEFAULTS.rateLimitPerMinute,
    maxConcurrentJobs:
      values.maxConcurrentJobs ?? LOCAL_TOOLS_DEFAULTS.maxConcurrentJobs,
  };
  return {
    localTools,
    deviceName: values.deviceName?.trim() || undefined,
  };
}
