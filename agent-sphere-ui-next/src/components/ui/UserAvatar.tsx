interface UserAvatarProps {
  src?: string;
  name?: string;
  className?: string;
}

export function UserAvatar({ src, name, className }: UserAvatarProps) {
  const initial = (name || 'U').trim().slice(0, 1).toUpperCase() || 'U';
  return (
    <span className={`user-avatar ${className || ''}`}>
      {src ? (
        <img className="user-avatar-img" src={src} alt="" />
      ) : (
        <span>{initial}</span>
      )}
    </span>
  );
}
