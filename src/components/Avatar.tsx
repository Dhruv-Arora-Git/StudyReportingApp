import { getInitials } from '../lib/gamification';

interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
};

export function Avatar({ name, avatarUrl, color = '#6366F1', size = 'md', className = '' }: AvatarProps) {
  const sizeClass = SIZE_MAP[size];

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-1 ring-white/15 ${className}`}
      />
    );
  }

  return (
    <div
      style={{
        background: `linear-gradient(135deg, ${color}, ${color}99)`,
      }}
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white ring-1 ring-white/20 shadow-inner ${className}`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
