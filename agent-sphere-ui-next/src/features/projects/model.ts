import dayjs from 'dayjs';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import {
  PROJECT_MEMBER_ROLE,
  PROJECT_WORKSPACE_LIMITS,
  REQUIREMENT_STATUS,
} from '@/constants/project';
import type {
  CommentMentionInput,
  ProjectAssistantAvatarVO,
  ProjectMemberVO,
  RequirementVO,
} from '@/services/agentSphere/project';
import { getApiOrigin, resolveApiUrl } from '@/utils/runtimeEnv';

export function isRequirementOverdue(
  requirement: Pick<RequirementVO, 'dueDate' | 'status'>,
): boolean {
  return Boolean(
    requirement.dueDate &&
      requirement.status !== REQUIREMENT_STATUS.DONE &&
      dayjs(requirement.dueDate).isBefore(dayjs(), 'day'),
  );
}

export function formatProjectPeriod(
  project: { startDate?: string; endDate?: string },
  fallback: string,
): string {
  const range = [project.startDate, project.endDate]
    .filter(Boolean)
    .join(' ~ ');
  return range || fallback;
}

export function sanitizeRichText(value?: string | null): string {
  if (!value) return '';
  if (typeof DOMParser === 'undefined') {
    return value.replace(/<[^>]*>/g, '');
  }
  const allowedTags = new Set([
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    's',
    'del',
    'u',
    'ul',
    'ol',
    'li',
    'h1',
    'h2',
    'h3',
    'blockquote',
    'code',
    'pre',
    'hr',
    'img',
    'div',
    'span',
  ]);
  const allowedAttributes: Record<string, Set<string>> = {
    img: new Set(['src', 'alt', 'title']),
  };
  const apiOrigin = getApiOrigin();
  const isSafeImageSource = (source: string) =>
    /^data:image\//i.test(source) ||
    source.startsWith('/api/v1/files/') ||
    (Boolean(apiOrigin) && source.startsWith(`${apiOrigin}/api/v1/files/`));
  const cleanChildren = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      const tag = child.tagName.toLowerCase();
      if (!allowedTags.has(tag)) {
        const nodes = Array.from(child.childNodes);
        child.replaceWith(...nodes);
        for (const node of nodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            cleanChildren(node as Element);
          }
        }
        continue;
      }
      const allowed = allowedAttributes[tag] || new Set<string>();
      for (const attribute of Array.from(child.attributes)) {
        if (!allowed.has(attribute.name)) {
          child.removeAttribute(attribute.name);
          continue;
        }
        if (
          tag === 'img' &&
          attribute.name === 'src' &&
          !isSafeImageSource(attribute.value)
        ) {
          child.removeAttribute(attribute.name);
          continue;
        }
        if (tag === 'img' && attribute.name === 'src') {
          const resolved = resolveApiUrl(attribute.value);
          if (resolved && resolved !== attribute.value) {
            child.setAttribute('src', resolved);
          }
        }
      }
      cleanChildren(child);
    }
  };
  const doc = new DOMParser().parseFromString(value, 'text/html');
  cleanChildren(doc.body);
  return doc.body.innerHTML;
}

export function collectCommentMentions(
  text: string,
  members: ProjectMemberVO[],
  avatars: ProjectAssistantAvatarVO[],
): CommentMentionInput[] {
  const mentions = new Map<string, CommentMentionInput>();
  for (const member of members) {
    const name = member.displayName || `#${member.userId}`;
    if (member.userId && text.includes(`@${name}`)) {
      mentions.set(`USER:${member.userId}`, {
        mentionType: 'USER',
        targetUserId: member.userId,
      });
    }
  }
  for (const avatar of avatars) {
    if (text.includes(`@${avatar.name}`)) {
      mentions.set(`AVATAR:${avatar.agentId}`, {
        mentionType: 'AVATAR',
        targetAgentId: avatar.agentId,
      });
    }
  }
  return Array.from(mentions.values());
}

export function fileKeyToDownloadName(fileKey: string): string {
  const tail = fileKey.split('/').pop() || fileKey;
  return tail || 'download';
}

export const MENTION_REFRESH_DELAY_MS =
  PROJECT_WORKSPACE_LIMITS.MENTION_REFRESH_DELAY_MS;

export function canViewProjectBaseline(params: {
  userId?: number | null;
  ownerUserId?: number | null;
  memberRole?: string | null;
  superAdmin?: boolean;
  permissions?: string[];
}): boolean {
  if (params.superAdmin) return true;
  if (hasPermission(params.permissions, PERMISSIONS.INSTANCE_TENANT)) {
    return true;
  }
  if (
    params.userId != null &&
    params.ownerUserId != null &&
    Number(params.userId) === Number(params.ownerUserId)
  ) {
    return true;
  }
  const role = String(params.memberRole || '').toUpperCase();
  return (
    role === PROJECT_MEMBER_ROLE.OWNER || role === PROJECT_MEMBER_ROLE.MANAGER
  );
}
