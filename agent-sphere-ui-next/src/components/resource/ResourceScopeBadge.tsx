import { useIntl } from '@umijs/max';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import {
  RESOURCE_SCOPE,
  RESOURCE_SCOPE_LABEL_KEYS,
  RESOURCE_SCOPE_READ_ONLY_INHERITED_KEY,
  RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
} from '@/constants/status';

const FALLBACK_SCOPE_TONE: TagTone = 'default';

export const RESOURCE_SCOPE_TONES: Record<string, TagTone> = {
  [RESOURCE_SCOPE.USER]: 'default',
  [RESOURCE_SCOPE.ENTERPRISE]: 'blue',
  [RESOURCE_SCOPE.ORGANIZATION]: 'teal',
  [RESOURCE_SCOPE.PLATFORM]: 'purple',
};

export interface ResourceScopeBadgeProps {
  scope?: string | null;
  tone?: TagTone;
  readOnlyInherited?: boolean;
  className?: string;
}

export function normalizeResourceScope(scope?: string | null): string {
  return String(scope || '').trim().toUpperCase();
}

export function getResourceScopeLabelKey(scope?: string | null): string {
  const normalized = normalizeResourceScope(scope);
  return (
    RESOURCE_SCOPE_LABEL_KEYS[normalized] || RESOURCE_SCOPE_UNKNOWN_LABEL_KEY
  );
}

export function getResourceScopeTone(scope?: string | null): TagTone {
  const normalized = normalizeResourceScope(scope);
  return RESOURCE_SCOPE_TONES[normalized] || FALLBACK_SCOPE_TONE;
}

export function ResourceScopeBadge({
  scope,
  tone,
  readOnlyInherited = false,
  className,
}: ResourceScopeBadgeProps) {
  const intl = useIntl();
  const normalized = normalizeResourceScope(scope);
  const classes = className ? `inline-actions ${className}` : 'inline-actions';

  return (
    <span className={classes} data-scope={normalized || undefined}>
      <TagPill tone={tone ?? getResourceScopeTone(scope)}>
        {intl.formatMessage({ id: getResourceScopeLabelKey(scope) })}
      </TagPill>
      {readOnlyInherited ? (
        <span className="faint">
          {intl.formatMessage({ id: RESOURCE_SCOPE_READ_ONLY_INHERITED_KEY })}
        </span>
      ) : null}
    </span>
  );
}
