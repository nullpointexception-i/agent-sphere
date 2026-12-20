import type { ReactNode } from 'react';
import { avatarToneOf, initialsOf } from '../model';

export type CollabAvatarSize = 'sm' | 'md' | 'lg' | 'xl';

interface CollabAvatarProps {
  name?: string | null;
  src?: string;
  shape?: 'circle' | 'square';
  size?: CollabAvatarSize;
  icon?: ReactNode;
  className?: string;
}

export function CollabAvatar({
  name,
  src,
  shape = 'circle',
  size = 'md',
  icon,
  className,
}: CollabAvatarProps) {
  const classes = [
    'collab-avatar',
    `tone-${avatarToneOf(name)}`,
    `size-${size}`,
    shape === 'square' ? 'square' : '',
    className || '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} title={name || undefined}>
      {src ? (
        <img className="collab-avatar-img" src={src} alt="" />
      ) : icon ? (
        icon
      ) : (
        <span>{initialsOf(name)}</span>
      )}
    </span>
  );
}
