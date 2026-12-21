export const REQUIREMENT_STATUS = {
  DRAFT: 'DRAFT',
  REVIEWING: 'REVIEWING',
  APPROVED: 'APPROVED',
  IN_PROGRESS: 'IN_PROGRESS',
  DONE: 'DONE',
  REJECTED: 'REJECTED',
} as const;

export const REQUIREMENT_STATUS_LIST = [
  REQUIREMENT_STATUS.DRAFT,
  REQUIREMENT_STATUS.REVIEWING,
  REQUIREMENT_STATUS.APPROVED,
  REQUIREMENT_STATUS.IN_PROGRESS,
  REQUIREMENT_STATUS.DONE,
  REQUIREMENT_STATUS.REJECTED,
] as const;

export const PROJECT_STATUS = {
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
} as const;

export const PROJECT_MEMBER_ROLE = {
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  MEMBER: 'MEMBER',
  VIEWER: 'VIEWER',
} as const;

export const PROJECT_MEMBER_ROLE_LIST = [
  PROJECT_MEMBER_ROLE.OWNER,
  PROJECT_MEMBER_ROLE.MANAGER,
  PROJECT_MEMBER_ROLE.MEMBER,
  PROJECT_MEMBER_ROLE.VIEWER,
] as const;

export const PROJECT_STATUS_LABEL_KEYS: Record<string, string> = {
  [PROJECT_STATUS.ACTIVE]: 'projects.status.active',
  [PROJECT_STATUS.ARCHIVED]: 'projects.status.archived',
};

export const REQUIREMENT_STATUS_LABEL_KEYS: Record<string, string> = {
  [REQUIREMENT_STATUS.DRAFT]: 'projects.requirementStatus.draft',
  [REQUIREMENT_STATUS.REVIEWING]: 'projects.requirementStatus.reviewing',
  [REQUIREMENT_STATUS.APPROVED]: 'projects.requirementStatus.approved',
  [REQUIREMENT_STATUS.IN_PROGRESS]: 'projects.requirementStatus.inProgress',
  [REQUIREMENT_STATUS.DONE]: 'projects.requirementStatus.done',
  [REQUIREMENT_STATUS.REJECTED]: 'projects.requirementStatus.rejected',
};

export const REQUIREMENT_STATUS_COLORS: Record<string, string> = {
  [REQUIREMENT_STATUS.DRAFT]: '#8b96a9',
  [REQUIREMENT_STATUS.REVIEWING]: '#ea8a15',
  [REQUIREMENT_STATUS.APPROVED]: '#2f6fed',
  [REQUIREMENT_STATUS.IN_PROGRESS]: '#6f4bd8',
  [REQUIREMENT_STATUS.DONE]: '#2fa35c',
  [REQUIREMENT_STATUS.REJECTED]: '#e5484d',
};

export const PROJECT_MEMBER_ROLE_LABEL_KEYS: Record<string, string> = {
  [PROJECT_MEMBER_ROLE.OWNER]: 'projects.memberRole.owner',
  [PROJECT_MEMBER_ROLE.MANAGER]: 'projects.memberRole.manager',
  [PROJECT_MEMBER_ROLE.MEMBER]: 'projects.memberRole.member',
  [PROJECT_MEMBER_ROLE.VIEWER]: 'projects.memberRole.viewer',
};

export const PROJECT_TAB = {
  PROJECTS: 'projects',
  REQUIREMENTS: 'requirements',
} as const;

export type ProjectTab = (typeof PROJECT_TAB)[keyof typeof PROJECT_TAB];

export const PROJECT_WORKSPACE_LIMITS = {
  PROJECT_PAGE_SIZE: 12,
  LANE_PAGE_SIZE: 5,
  GANTT_PAGE_SIZE: 500,
  DETAIL_PAGE_SIZE: 100,
  OPTION_PAGE_SIZE: 100,
  CONTACT_PAGE_SIZE: 100,
  CONTEXT_LIMIT: 30,
  FORM_MODAL_WIDTH: 640,
  MAX_IMAGE_BYTES: 5 * 1024 * 1024,
  MENTION_REFRESH_DELAY_MS: 10000,
  BASELINE_REFRESH_DELAY_MS: 4000,
  SETTINGS_REFRESH_DELAY_MS: 800,
} as const;

export const ASSISTANT_TAB = {
  CHAT: 'chat',
  BASELINE: 'baseline',
  INBOX: 'inbox',
  AVATARS: 'avatars',
} as const;
