import { API_BASE } from './api';

const withBase = (path: string) => `${API_BASE}${path}`;

export const API_PATHS = {
  AUTH_LOGIN: withBase('/auth/login'),
  AUTH_LOGOUT: withBase('/auth/logout'),
  AUTH_LOGOUT_ALL: withBase('/auth/logout-all'),
  AUTH_REGISTER: withBase('/auth/register'),
  AUTH_CHECK_USERNAME: withBase('/auth/check-username'),
  AUTH_ME: withBase('/auth/me'),
  AUTH_PREFERENCES: withBase('/auth/preferences'),
  AUTH_PROFILE: withBase('/auth/profile'),
  AUTH_PASSWORD: withBase('/auth/password'),
  SSO_PROVIDERS: withBase('/auth/sso/providers'),
  SSO_AUTHORIZE: withBase('/auth/sso/authorize'),
  SSO_EXCHANGE: withBase('/auth/sso/exchange'),

  TENANTS_MINE: withBase('/admin/tenants/mine'),
  TENANTS_SWITCH: withBase('/admin/tenants/switch'),
  TENANTS_TREE: withBase('/admin/tenants/tree'),
  TENANTS: withBase('/admin/tenants'),
  TENANT_DETAIL: (id: number) => withBase(`/admin/tenants/${id}`),
  TENANT_STATUS: (id: number) => withBase(`/admin/tenants/${id}/status`),
  TENANT_ASSIGN: withBase('/admin/tenants/assign'),
  TENANT_USER_ASSIGNMENTS: (userId: number) =>
    withBase(`/admin/tenants/user/${userId}`),
  TENANT_CURRENT_INSTANCE: (id: number) =>
    withBase(`/admin/tenants/${id}/current-instance`),

  ADMIN_ENTERPRISES: withBase('/admin/enterprises'),
  ADMIN_COMPLETIONS: withBase('/admin/completions'),
  ADMIN_COMPLETION_DETAIL: (id: number) => withBase(`/admin/completions/${id}`),
  ADMIN_COMPLETION_PROMPTS: (id: number) =>
    withBase(`/admin/completions/${id}/prompts`),
  ADMIN_COMPLETION_ACTIVATE: (id: number) =>
    withBase(`/admin/completions/${id}/activate`),
  ADMIN_COMPLETION_CALLS: (id: number) =>
    withBase(`/admin/completions/${id}/calls`),
  ADMIN_ENTERPRISE_DETAIL: (id: number) => withBase(`/admin/enterprises/${id}`),
  ADMIN_ENTERPRISE_STATUS: (id: number) =>
    withBase(`/admin/enterprises/${id}/status`),
  ENTERPRISE_ORGANIZATIONS: withBase('/enterprise/organizations'),
  ENTERPRISE_ORGANIZATION_DETAIL: (id: number) =>
    withBase(`/enterprise/organizations/${id}`),
  ENTERPRISE_ORGANIZATION_STATUS: (id: number) =>
    withBase(`/enterprise/organizations/${id}/status`),

  INSTANCES: withBase('/instance/instances'),
  INSTANCES_ALL: withBase('/instance/instances/all'),
  INSTANCES_BATCH: withBase('/instance/instances/batch'),
  INSTANCES_LATEST: (limit: number) =>
    withBase(`/instance/instances/latest/${limit}`),
  INSTANCE_DETAIL: (id: number) => withBase(`/instance/instances/${id}`),
  INSTANCE_MODEL_ROUTE: (id: number) =>
    withBase(`/instance/instances/${id}/model-route`),
  INSTANCE_CAPABILITIES: withBase('/instance/instance-capabilities'),
  INSTANCE_CAPABILITIES_FULL: (instanceId: number) =>
    withBase(`/instance/instance-capabilities/full?instanceId=${instanceId}`),
  INSTANCE_CAPABILITIES_BATCH: withBase(
    '/instance/instance-capabilities/batch',
  ),
  INSTANCE_CAPABILITY_DETAIL: (id: number) =>
    withBase(`/instance/instance-capabilities/${id}`),

  SESSION_PAGE_BY_INSTANCE: withBase('/instance/sessions/page'),
  SESSIONS: withBase('/instance/sessions'),
  SESSIONS_BATCH: withBase('/instance/sessions/batch'),
  SESSION_DETAIL: (id: number) => withBase(`/instance/sessions/${id}`),
  SESSION_RUN_MODE: (id: number) =>
    withBase(`/instance/sessions/${id}/run-mode`),
  SESSION_ACTIVE_INPUT_MODE: (id: number) =>
    withBase(`/instance/sessions/${id}/active-input-mode`),
  SESSION_DEVICE_CONNECTION: (id: number) =>
    withBase(`/instance/sessions/${id}/device-connection`),
  SESSION_TIMELINE: (id: number) =>
    withBase(`/instance/sessions/${id}/timeline`),
  SESSION_BACKGROUND_JOBS: (id: number) =>
    withBase(`/instance/sessions/${id}/background-jobs`),
  SESSION_BACKGROUND_JOB_STOP: (sessionId: number, jobId: string) =>
    withBase(
      `/instance/sessions/${sessionId}/background-jobs/${encodeURIComponent(jobId)}/stop`,
    ),
  SESSION_TOOL_CALL_BACKGROUND: (sessionId: number, toolCallRecordId: number) =>
    withBase(
      `/instance/sessions/${sessionId}/tool-calls/${toolCallRecordId}/background`,
    ),
  SESSION_BACKGROUND_ALL: (sessionId: number) =>
    withBase(`/instance/sessions/${sessionId}/background`),
  SESSION_USAGE: (id: number) => withBase(`/instance/sessions/${id}/usage`),
  SESSION_USAGE_SERIES: (sessionId: number, runId: number) =>
    withBase(`/instance/runs/${runId}/usage-series?sessionId=${sessionId}`),
  SESSION_CONTEXT_COMPOSITION: (id: number) =>
    withBase(`/instance/sessions/${id}/context-composition`),
  SESSION_TOOL_STATS: (id: number) =>
    withBase(`/instance/sessions/${id}/tool-stats`),
  SESSION_LATEST_TOOL_CALLS: (id: number) =>
    withBase(`/instance/sessions/${id}/toolcalls/latest`),
  SESSION_TODOS: (id: number) => withBase(`/instance/sessions/${id}/todos`),
  SESSION_MESSAGE_HISTORY: (id: number) =>
    withBase(`/instance/sessions/${id}/history/messages`),
  SESSION_MESSAGE_FEEDBACK: (sessionId: number, interactionId: number) =>
    withBase(
      `/instance/sessions/${sessionId}/messages/${interactionId}/feedback`,
    ),
  SESSION_SUB_AGENT_RUNS: (id: number) =>
    withBase(`/instance/sessions/${id}/sub-agent-runs`),
  SESSION_DOCUMENTS: withBase('/artifacts/documents'),
  DOCUMENTS: withBase('/artifacts/documents'),
  DOCUMENT_DETAIL: (id: number) => withBase(`/artifacts/documents/${id}`),
  DOCUMENT_BATCH: withBase('/artifacts/documents/batch'),
  DOCUMENT_MOVE: (id: number) => withBase(`/artifacts/documents/${id}/folder`),
  DOCUMENT_INSTANCE_DOCS: (instanceId: number) =>
    withBase(`/artifacts/documents/instances/${instanceId}`),
  DOCUMENT_SESSION_DOCS: (sessionId: number) =>
    withBase(`/artifacts/documents/sessions/${sessionId}`),
  DOCUMENT_FOLDERS: withBase('/artifacts/documents/folders'),
  DOCUMENT_FOLDER_DETAIL: (id: number) =>
    withBase(`/artifacts/documents/folders/${id}`),
  DOCUMENT_COMMENTS: (id: number) =>
    withBase(`/artifacts/documents/${id}/comments`),
  DOCUMENT_COMMENT_DETAIL: (id: number) =>
    withBase(`/artifacts/documents/comments/${id}`),
  DOCUMENT_COMMENT_RESOLVE: (id: number) =>
    withBase(`/artifacts/documents/comments/${id}/resolve`),
  DOCUMENT_COMMENT_REOPEN: (id: number) =>
    withBase(`/artifacts/documents/comments/${id}/reopen`),
  DOCUMENT_SHARE: (id: number) => withBase(`/artifacts/documents/${id}/share`),
  DOCUMENT_SHARED_BY_TOKEN: (token: string) =>
    withBase(`/artifacts/documents/shared/${encodeURIComponent(token)}`),

  TASKS_PAGE: withBase('/tasks/page'),
  TASK_DETAIL: (id: number) => withBase(`/tasks/${id}`),
  TASK_STOP: (id: number) => withBase(`/tasks/${id}/stop`),
  TASK_AUTOMATIONS: withBase('/task-automations'),
  TASK_AUTOMATION_PAGE: withBase('/task-automations/page'),
  TASK_AUTOMATION_DETAIL: (id: number) => withBase(`/task-automations/${id}`),
  TASK_AUTOMATION_LOGS: (id: number) =>
    withBase(`/task-automations/${id}/logs`),
  TASK_AUTOMATION_PREVIEW: withBase('/task-automations/preview'),
  TASK_AUTOMATION_PAUSE: (id: number) =>
    withBase(`/task-automations/${id}/pause`),
  TASK_AUTOMATION_RESUME: (id: number) =>
    withBase(`/task-automations/${id}/resume`),
  TASK_AUTOMATION_CANCEL: (id: number) =>
    withBase(`/task-automations/${id}/cancel`),

  RUNS: withBase('/instance/runs'),
  RUN_DETAIL: (id: number) => withBase(`/instance/runs/${id}`),
  RUN_USAGE: (id: number) => withBase(`/instance/runs/${id}/usage`),
  RUN_USAGE_SERIES: (runId: number) =>
    withBase(`/instance/runs/${runId}/usage-series`),
  RUN_ACTIVITIES: (runId: number) =>
    withBase(`/instance/runs/${runId}/activities`),
  RUN_ACTIVITY_DETAIL: (runId: number, activityType: string, id: number) =>
    withBase(
      `/instance/runs/${runId}/activities/${encodeURIComponent(activityType)}/${id}`,
    ),

  RUNTIME_CHAT: (sessionId: number) => withBase(`/runtime/${sessionId}/chat`),
  RUNTIME_STATE: (sessionId: number) => withBase(`/runtime/${sessionId}/state`),
  RUNTIME_REASONING: (sessionId: number) =>
    withBase(`/runtime/${sessionId}/reasoning`),
  RUNTIME_STOP: (sessionId: number) => withBase(`/runtime/${sessionId}/stop`),
  RUNTIME_RUN_STOP: (sessionId: number, runId: number) =>
    withBase(`/runtime/${sessionId}/run/${runId}/stop`),
  RUNTIME_STREAM: (sessionId: number | string) =>
    withBase(`/runtime/${sessionId}/stream`),
  RUNTIME_QUEUE: (sessionId: number) => withBase(`/runtime/${sessionId}/queue`),
  RUNTIME_QUEUE_ITEM: (sessionId: number, queueId: string) =>
    withBase(`/runtime/${sessionId}/queue/${encodeURIComponent(queueId)}`),
  RUNTIME_TOOL_APPROVALS_PENDING: (sessionId: number) =>
    withBase(`/runtime/${sessionId}/tool-approvals/pending`),
  RUNTIME_TOOL_APPROVAL_RESOLVE: (
    sessionId: number,
    runId: number,
    approvalId: string,
  ) =>
    withBase(
      `/runtime/${sessionId}/run/${runId}/tool-approvals/${encodeURIComponent(approvalId)}`,
    ),
  RUNTIME_CLARIFICATIONS_PENDING: (sessionId: number) =>
    withBase(`/runtime/${sessionId}/clarifications/pending`),
  RUNTIME_CLARIFICATIONS_RESOLVE: (sessionId: number, runId: number) =>
    withBase(`/runtime/${sessionId}/run/${runId}/clarifications/resolve`),
  RUNTIME_CLARIFY: (sessionId: number, runId: number) =>
    withBase(`/runtime/${sessionId}/run/${runId}/clarify`),
  RUNTIME_USER_CONNECTIONS: withBase('/runtime/user/connections'),
  RUNTIME_USER_CONNECTIONS_PREFERRED: withBase(
    '/runtime/user/connections/preferred',
  ),
  FILES_UPLOAD: withBase('/files/upload'),
  FILES_COMMENT_ATTACHMENTS: withBase('/files/comment-attachments'),
  FILE_DETAIL: (fileKey: string) =>
    withBase(`/files/${encodeURIComponent(fileKey)}`),

  MODEL_PROVIDERS: withBase('/model/providers'),
  MODEL_PROVIDERS_COUNT: withBase('/model/providers/count'),
  MODEL_PROVIDERS_PAGE: withBase('/model/providers/page'),
  MODEL_PROVIDERS_COMPANIES: withBase('/model/providers/companies'),
  MODEL_PROVIDER_DETAIL: (id: number) => withBase(`/model/providers/${id}`),
  MODEL_PROVIDER_ACTIVE_KEY: (id: number) =>
    withBase(`/model/providers/${id}/active-key`),
  MODEL_API_KEYS: withBase('/model/api-keys'),
  MODEL_API_KEY_DETAIL: (id: number) => withBase(`/model/api-keys/${id}`),
  MODEL_ROUTES: withBase('/model/routes'),
  MODEL_ROUTES_SYSTEM: withBase('/model/routes/system'),
  MODEL_ROUTES_DEFAULT: withBase('/model/routes/default'),
  MODEL_ROUTE_DETAIL: (id: number) => withBase(`/model/routes/${id}`),
  MODEL_ROUTE_DEFAULT: (id: number) => withBase(`/model/routes/${id}/default`),

  MCP: withBase('/capability/mcp'),
  MCP_DETAIL: (id: number) => withBase(`/capability/mcp/${id}`),
  MCP_TEST: (id: number) => withBase(`/capability/mcp/${id}/test`),
  MCP_AUTO_UPDATE: (id: number) =>
    withBase(`/capability/mcp/${id}/auto-update`),
  MCP_PUBLISH_STATE: (id: number) =>
    withBase(`/capability/mcp/${id}/publish-state`),
  MCP_PUBLISH: (id: number) => withBase(`/capability/mcp/${id}/publish`),
  MCP_WITHDRAW: (id: number) => withBase(`/capability/mcp/${id}/withdraw`),
  MCP_TOOLS: (id: number) => withBase(`/capability/mcp/${id}/tools`),
  MCP_TOOL_CALL: (id: number, toolName: string) =>
    withBase(
      `/capability/mcp/${id}/tools/${encodeURIComponent(toolName)}/call`,
    ),
  MCP_HUB: withBase('/capability/mcp/hub'),
  MCP_HUB_FOLLOWED: withBase('/capability/mcp/hub/followed'),
  MCP_HUB_DETAIL: (hubId: number) => withBase(`/capability/mcp/hub/${hubId}`),
  MCP_HUB_FOLLOW: (hubId: number) =>
    withBase(`/capability/mcp/hub/${hubId}/follow`),
  MCP_HUB_INSTALL: (hubId: number) =>
    withBase(`/capability/mcp/hub/${hubId}/install`),
  MCP_HUB_TAKEDOWN: (hubId: number) =>
    withBase(`/capability/mcp/hub/${hubId}/takedown`),

  SKILL: withBase('/capability/skill'),
  SKILL_DETAIL: (id: number) => withBase(`/capability/skill/${id}`),
  SKILL_STATUS: (id: number) => withBase(`/capability/skill/${id}/status`),
  SKILL_VISIBILITY: (id: number) =>
    withBase(`/capability/skill/${id}/visibility`),
  SKILL_PUBLISH: (id: number) => withBase(`/capability/skill/${id}/publish`),
  SKILL_WITHDRAW: (id: number) => withBase(`/capability/skill/${id}/withdraw`),
  SKILL_PUBLISH_STATE: (id: number) =>
    withBase(`/capability/skill/${id}/publish-state`),
  SKILL_AUTO_UPDATE: (id: number) =>
    withBase(`/capability/skill/${id}/auto-update`),
  SKILL_HUB: withBase('/capability/skill/hub'),
  SKILL_HUB_FOLLOWED: withBase('/capability/skill/hub/followed'),
  SKILL_HUB_DETAIL: (hubId: number) =>
    withBase(`/capability/skill/hub/${hubId}`),
  SKILL_HUB_FOLLOW: (hubId: number) =>
    withBase(`/capability/skill/hub/${hubId}/follow`),
  SKILL_HUB_INSTALL: (hubId: number) =>
    withBase(`/capability/skill/hub/${hubId}/install`),
  SKILL_HUB_TAKEDOWN: (hubId: number) =>
    withBase(`/capability/skill/hub/${hubId}/takedown`),
  CLI: withBase('/capability/cli'),
  CLI_DETAIL: (id: number) => withBase(`/capability/cli/${id}`),
  CLI_STATUS: (id: number) => withBase(`/capability/cli/${id}/status`),
  CLI_PUBLISH: (id: number) => withBase(`/capability/cli/${id}/publish`),
  CLI_WITHDRAW: (id: number) => withBase(`/capability/cli/${id}/withdraw`),
  CLI_PUBLISH_STATE: (id: number) =>
    withBase(`/capability/cli/${id}/publish-state`),
  CLI_AUTO_UPDATE: (id: number) =>
    withBase(`/capability/cli/${id}/auto-update`),
  CLI_HUB: withBase('/capability/cli/hub'),
  CLI_HUB_FOLLOWED: withBase('/capability/cli/hub/followed'),
  CLI_HUB_DETAIL: (hubId: number) => withBase(`/capability/cli/hub/${hubId}`),
  CLI_HUB_FOLLOW: (hubId: number) =>
    withBase(`/capability/cli/hub/${hubId}/follow`),
  CLI_HUB_INSTALL: (hubId: number) =>
    withBase(`/capability/cli/hub/${hubId}/install`),
  CLI_SYNC_NOW: withBase('/capability/cli/sync-now'),
  BUILTIN: withBase('/capability/builtin'),

  DEVICES: withBase('/devices'),
  DEVICE_REGISTER: withBase('/devices/register'),
  DEVICES_SUMMARY: withBase('/devices/summary'),
  DEVICE_DETAIL: (id: number) => withBase(`/devices/${id}`),
  DEVICE_TOKEN: (id: number) => withBase(`/devices/${id}/token`),
  DEVICE_TOOL_AUTHORIZATION: (deviceId: number) =>
    withBase(`/devices/${deviceId}/tool-authorization`),
  DEVICE_TOOLS_CATALOG: withBase('/device-tools/catalog'),
  DEVICE_TOOL_RUNS: withBase('/device-tool-runs'),
  DEVICE_TOOL_RUN_PAGE: withBase('/device-tool-runs/page'),
  DEVICE_TOOL_RUN_CANCEL: (id: number) =>
    withBase(`/device-tool-runs/${id}/cancel`),

  WORKSPACE_CONTACTS_USERS: withBase('/workspace/contacts/users'),

  IM_CONVERSATIONS: withBase('/im/conversations'),
  IM_CONVERSATION_AGENT_DM: withBase('/im/conversations/agent-dm'),
  IM_CONVERSATION_ENTITY: withBase('/im/conversations/entity'),
  IM_CONVERSATION_DETAIL: (id: number) => withBase(`/im/conversations/${id}`),
  IM_CONVERSATION_PARTICIPANT: (
    conversationId: number,
    participantId: number,
  ) =>
    withBase(
      `/im/conversations/${conversationId}/participants/${participantId}`,
    ),
  IM_CONVERSATION_PARTICIPANT_ROLE: (
    conversationId: number,
    participantId: number,
  ) =>
    withBase(
      `/im/conversations/${conversationId}/participants/${participantId}/role`,
    ),
  IM_CONVERSATION_OWNER: (id: number) =>
    withBase(`/im/conversations/${id}/owner`),
  IM_CONVERSATION_INVITE_POLICY: (id: number) =>
    withBase(`/im/conversations/${id}/invite-policy`),
  IM_CONVERSATION_GATE_CONFIG: (id: number) =>
    withBase(`/im/conversations/${id}/gate-config`),
  IM_CONVERSATION_MESSAGES: (id: number) =>
    withBase(`/im/conversations/${id}/messages`),
  IM_CONVERSATION_MESSAGE_PAGE: (id: number) =>
    withBase(`/im/conversations/${id}/messages/page`),
  IM_CONVERSATION_MESSAGE_DETAIL: (conversationId: number, messageId: number) =>
    withBase(`/im/conversations/${conversationId}/messages/${messageId}`),
  IM_CONVERSATION_PARTICIPANTS: (id: number) =>
    withBase(`/im/conversations/${id}/participants`),
  IM_CONVERSATION_AGENTS: (id: number) =>
    withBase(`/im/conversations/${id}/agents`),
  IM_CONVERSATION_READ: (id: number) =>
    withBase(`/im/conversations/${id}/read`),
  IM_CONVERSATION_SETTING: (id: number) =>
    withBase(`/im/conversations/${id}/setting`),
  IM_CONVERSATION_CLEAR_HISTORY: (id: number) =>
    withBase(`/im/conversations/${id}/clear-history`),
  IM_CONVERSATION_CLARIFICATION_ANSWER: (id: number, inputId: string) =>
    withBase(
      `/im/conversations/${id}/clarifications/${encodeURIComponent(inputId)}/answer`,
    ),
  IM_CONVERSATION_SESSION_INPUT_APPROVE: (id: number, inputId: string) =>
    withBase(
      `/im/conversations/${id}/session-inputs/${encodeURIComponent(inputId)}/approve`,
    ),
  IM_CONVERSATION_RUN: (id: number) => withBase(`/im/conversations/${id}/run`),
  IM_CONVERSATION_RUN_STOP: (id: number) =>
    withBase(`/im/conversations/${id}/run/stop`),
  IM_CONVERSATION_GROUP_ROUTER_SESSION: (id: number) =>
    withBase(`/im/conversations/${id}/group-router-session`),
  IM_CONVERSATION_GROUP_ROUTER_TIMELINE: (id: number) =>
    withBase(`/im/conversations/${id}/group-router-session/timeline`),
  IM_ATTACHMENTS: (id: number) =>
    withBase(`/im/conversations/${id}/attachments`),
  IM_STREAM: withBase('/im/stream'),

  SUPER_AGENTS: withBase('/super-agents'),
  SUPER_AGENT_DETAIL: (id: number) => withBase(`/super-agents/${id}`),
  SUPER_AGENT_PAUSE: (id: number) => withBase(`/super-agents/${id}/pause`),
  SUPER_AGENT_RESUME: (id: number) => withBase(`/super-agents/${id}/resume`),
  SUPER_AGENT_VISIBILITY: (id: number) =>
    withBase(`/super-agents/${id}/visibility`),
  SUPER_AGENT_MODEL_ROUTE: (id: number) =>
    withBase(`/super-agents/${id}/model-route`),
  SUPER_AGENT_EVENTS: (id: number) => withBase(`/super-agents/${id}/events`),
  SUPER_AGENT_WORK_ITEMS: (id: number) =>
    withBase(`/super-agents/${id}/work-items`),
  SUPER_AGENT_WORK_ITEM_PAGE: (id: number) =>
    withBase(`/super-agents/${id}/work-items/page`),
  SUPER_AGENT_WORK_ITEM_DETAIL: (agentId: number, itemId: number) =>
    withBase(`/super-agents/${agentId}/work-items/${itemId}`),
  SUPER_AGENT_WORK_ITEM_TIMELINE: (agentId: number, itemId: number) =>
    withBase(`/super-agents/${agentId}/work-items/${itemId}/timeline`),
  SUPER_AGENT_WORK_ITEM_RETRY: (agentId: number, itemId: number) =>
    withBase(`/super-agents/${agentId}/work-items/${itemId}/retry`),
  SUPER_AGENT_WORK_ITEM_CANCEL: (agentId: number, itemId: number) =>
    withBase(`/super-agents/${agentId}/work-items/${itemId}/cancel`),
  SUPER_AGENT_WORK_ITEM_CONFIRM: (agentId: number, itemId: number) =>
    withBase(`/super-agents/${agentId}/work-items/${itemId}/confirm`),
  SUPER_AGENT_APPROVALS_PENDING: withBase('/super-agents/approvals/pending'),
  SUPER_AGENT_APPROVAL_RESOLVE: (approvalId: string) =>
    withBase(
      `/super-agents/approvals/${encodeURIComponent(approvalId)}/resolve`,
    ),
  SUPER_AGENT_INSTANCES: (id: number) =>
    withBase(`/super-agents/${id}/instances`),
  SUPER_AGENT_PUBLIC: withBase('/super-agents/public'),
  SUPER_AGENT_DEVICE_CONNECTION: (id: number) =>
    withBase(`/super-agents/${id}/device-connection`),
  SUPER_AGENT_TRAINING_SESSIONS: (id: number) =>
    withBase(`/super-agents/${id}/training-sessions`),
  SUPER_AGENT_TRAINING_MESSAGES: (agentId: number, sessionId: number) =>
    withBase(
      `/super-agents/${agentId}/training-sessions/${sessionId}/messages`,
    ),
  SUPER_AGENT_TRAINING_RESET: (agentId: number, sessionId: number) =>
    withBase(`/super-agents/${agentId}/training-sessions/${sessionId}/reset`),
  SUPER_AGENT_AVAILABLE_MODEL_ROUTES: withBase('/model/routes'),

  PROJECT_PROJECTS: withBase('/project/projects'),
  PROJECT_DETAIL: (id: number) => withBase(`/project/projects/${id}`),
  PROJECT_ARCHIVE: (id: number) => withBase(`/project/projects/${id}/archive`),
  PROJECT_MEMBERS: (id: number) => withBase(`/project/projects/${id}/members`),
  PROJECT_MEMBER: (id: number, userId: number) =>
    withBase(`/project/projects/${id}/members/${userId}`),
  PROJECT_REQUIREMENTS: (projectId: number) =>
    withBase(`/project/projects/${projectId}/requirements`),
  PROJECT_REQUIREMENT_PAGE: withBase('/project/requirements'),
  PROJECT_REQUIREMENT_DETAIL: (id: number) =>
    withBase(`/project/requirements/${id}`),
  PROJECT_REQUIREMENT_STATUS: (id: number) =>
    withBase(`/project/requirements/${id}/status`),
  PROJECT_REQUIREMENT_ACTIVITIES: (id: number) =>
    withBase(`/project/requirements/${id}/activities`),
  PROJECT_REQUIREMENT_COMMENTS: (id: number) =>
    withBase(`/project/requirements/${id}/comments`),
  PROJECT_ASSISTANT_SESSION: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/session`),
  PROJECT_ASSISTANT_INBOX: withBase('/project/assistant/inbox'),
  PROJECT_ASSISTANT_CLARIFICATION: (clarificationId: string) =>
    withBase(
      `/project/assistant/clarifications/${encodeURIComponent(clarificationId)}/answer`,
    ),
  PROJECT_ASSISTANT_SETTINGS: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/settings`),
  PROJECT_ASSISTANT_AVATARS: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/avatars`),
  PROJECT_ASSISTANT_ANALYZE: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/analyze`),
  PROJECT_ASSISTANT_BASELINE: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/baseline`),
  PROJECT_ASSISTANT_BASELINE_SESSION: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/baseline-session`),
  PROJECT_ASSISTANT_BASELINE_SESSION_TIMELINE: (projectId: number) =>
    withBase(
      `/project/projects/${projectId}/assistant/baseline-session/timeline`,
    ),
  PROJECT_ASSISTANT_BASELINE_ANALYZE: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/baseline/analyze`),
  PROJECT_ASSISTANT_CONTEXT: (projectId: number) =>
    withBase(`/project/projects/${projectId}/assistant/context`),

  APPLICATIONS: withBase('/application/apps'),
  APPLICATION_MANAGE_APPS: withBase('/application/manage/apps'),
  APPLICATION_DETAIL: (id: number) => withBase(`/application/apps/${id}`),
  APPLICATION_SCENES: (id: number) =>
    withBase(`/application/apps/${id}/scenes`),
  APPLICATION_SCENE_DETAIL: (sceneId: number) =>
    withBase(`/application/apps/scenes/${sceneId}`),
  APPLICATION_SCENE_INSTANCE: (sceneId: number) =>
    withBase(`/application/apps/scenes/${sceneId}/instance`),
  APPLICATION_SCENE_SESSIONS: (sceneId: number) =>
    withBase(`/application/apps/scenes/${sceneId}/sessions`),
  APPLICATION_SCENE_CHAT_SESSION: (sceneId: number) =>
    withBase(`/application/apps/scenes/${sceneId}/chat-session`),
  APPLICATION_SCENE_TRAINING_SESSIONS: (sceneId: number) =>
    withBase(`/application/apps/scenes/${sceneId}/training-sessions`),
  APPLICATION_SCENE_TRAINING_MESSAGES: (sceneId: number, sessionId: number) =>
    withBase(
      `/application/apps/scenes/${sceneId}/training-sessions/${sessionId}/messages`,
    ),
  APPLICATION_SCENE_TRAINING_RESET: (sceneId: number, sessionId: number) =>
    withBase(
      `/application/apps/scenes/${sceneId}/training-sessions/${sessionId}/reset`,
    ),
  APPLICATION_SCENE_RUNS: (sceneId: number) =>
    withBase(`/application/apps/scenes/${sceneId}/runs`),
  APPLICATION_RUNS: withBase('/application/apps/runs'),
  APPLICATION_RUN_DETAIL: (id: number) =>
    withBase(`/application/apps/runs/${id}`),
  APPLICATION_RUN_CANCEL: (id: number) =>
    withBase(`/application/apps/runs/${id}/cancel`),
  APPLICATION_RUN_RESUME: (id: number) =>
    withBase(`/application/apps/runs/${id}/resume`),
  APPLICATION_MEMBERS: (id: number) =>
    withBase(`/application/apps/${id}/members`),
  APPLICATION_MANAGE_DETAIL: (id: number) =>
    withBase(`/application/manage/apps/${id}`),
  APPLICATION_MANAGE_STATUS: (id: number) =>
    withBase(`/application/manage/apps/${id}/status`),
  APPLICATION_MANAGE_MEMBERS: (id: number) =>
    withBase(`/application/manage/apps/${id}/members`),
  APPLICATION_MANAGE_MEMBER: (appId: number, userId: number) =>
    withBase(`/application/manage/apps/${appId}/members/${userId}`),
  APPLICATION_MANAGE_MEMBER_ROLES: withBase(
    '/application/manage/members/roles',
  ),
  APPLICATION_MANAGE_SCENES: (id: number) =>
    withBase(`/application/manage/apps/${id}/scenes`),
  APPLICATION_MANAGE_SCENE_DETAIL: (sceneId: number) =>
    withBase(`/application/manage/scenes/${sceneId}`),
  APPLICATION_MANAGE_SCENE_STATUS: (sceneId: number) =>
    withBase(`/application/manage/scenes/${sceneId}/status`),
  APPLICATION_MANAGE_SCENE_VALIDATE: (sceneId: number) =>
    withBase(`/application/manage/scenes/${sceneId}/validate`),
  APPLICATION_MANAGE_SCENE_VALIDATE_DRAFT: (appId: number) =>
    withBase(`/application/manage/apps/${appId}/scenes/validate`),
  APPLICATION_MANAGE_RUNS: withBase('/application/manage/runs'),

  ADMIN_USERS: withBase('/admin/users'),
  ADMIN_ROLES: withBase('/admin/roles'),
  ADMIN_ROLES_ALL: withBase('/admin/roles/all'),
  ADMIN_ROLE_DETAIL: (id: number) => withBase(`/admin/roles/${id}`),
  ADMIN_ROLES_BY_USER: (userId: number) =>
    withBase(`/admin/roles/user/${userId}`),
  ADMIN_ROLES_ASSIGN_PERMISSIONS: withBase('/admin/roles/assign-permissions'),
  ADMIN_ROLES_ASSIGN_USER: withBase('/admin/roles/assign-user'),
  ADMIN_PERMISSIONS: withBase('/admin/permissions'),
  ADMIN_PERMISSIONS_TREE: withBase('/admin/permissions/tree'),
  ADMIN_PERMISSIONS_BY_ROLE: (roleId: number) =>
    withBase(`/admin/permissions/role/${roleId}`),
  ADMIN_AUDIT_LOGS: withBase('/admin/audit-logs'),
  ADMIN_IDENTITY_PROVIDERS: withBase('/admin/identity-providers'),
  ADMIN_IDENTITY_PROVIDERS_PAGE: withBase('/admin/identity-providers/page'),
  ADMIN_IDENTITY_PROVIDER_DETAIL: (id: number) =>
    withBase(`/admin/identity-providers/${id}`),
  ADMIN_IDENTITY_PROVIDER_ENABLED: (id: number) =>
    withBase(`/admin/identity-providers/${id}/enabled`),
  ADMIN_IDENTITY_PROVIDER_TEST: (id: number) =>
    withBase(`/admin/identity-providers/${id}/test`),
  SYSTEM_CONFIG: withBase('/system/config'),
  SYSTEM_CONFIG_KEY: (key: string) =>
    withBase(`/system/config/${encodeURIComponent(key)}`),
  SYSTEM_CONFIG_PUBLIC: withBase('/system/config/public'),
  SYSTEM_DICT: withBase('/system/dict'),
  ADMIN_DICTIONARIES: withBase('/admin/dictionaries'),
  ADMIN_DICTIONARY_DETAIL: (id: number) =>
    withBase(`/admin/dictionaries/${id}`),
} as const;
