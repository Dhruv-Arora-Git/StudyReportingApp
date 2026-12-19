import React from 'react';
import {
  Compass,
  Rocket,
  Atom,
  Mountain,
  Feather,
  Zap,
  Gem,
  Orbit,
  Flame,
  Sprout,
  Waves,
  Sparkles,
} from 'lucide-react';

export interface AvatarPreset {
  id: string;
  label: string;
  from: string;
  to: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'compass', label: 'Compass', from: '#0F766E', to: '#14B8A6', Icon: Compass },
  { id: 'rocket', label: 'Rocket', from: '#4338CA', to: '#6366F1', Icon: Rocket },
  { id: 'atom', label: 'Atom', from: '#0369A1', to: '#38BDF8', Icon: Atom },
  { id: 'mountain', label: 'Peak', from: '#047857', to: '#34D399', Icon: Mountain },
  { id: 'feather', label: 'Quill', from: '#6D28D9', to: '#A78BFA', Icon: Feather },
  { id: 'zap', label: 'Spark', from: '#B45309', to: '#FBBF24', Icon: Zap },
  { id: 'gem', label: 'Prism', from: '#BE123C', to: '#FB7185', Icon: Gem },
  { id: 'orbit', label: 'Orbit', from: '#1D4ED8', to: '#60A5FA', Icon: Orbit },
  { id: 'flame', label: 'Blaze', from: '#C2410C', to: '#FB923C', Icon: Flame },
  { id: 'sprout', label: 'Sprout', from: '#15803D', to: '#4ADE80', Icon: Sprout },
  { id: 'waves', label: 'Wave', from: '#0E7490', to: '#22D3EE', Icon: Waves },
  { id: 'sparkles', label: 'Nova', from: '#A21CAF', to: '#E879F9', Icon: Sparkles },
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getPresetForUser(name: string, avatarUrl?: string | null): AvatarPreset {
  if (avatarUrl && avatarUrl.startsWith('icon:')) {
    const id = avatarUrl.slice(5);
    const found = AVATAR_PRESETS.find((p) => p.id === id);
    if (found) return found;
  }
  const idx = hashString(name.trim().toLowerCase() || 'student') % AVATAR_PRESETS.length;
  return AVATAR_PRESETS[idx];
}

export const AVATAR_FRAME_CLASSES: Record<string, string> = {
  frame_electric: 'ring-2 ring-blue-400 shadow-[0_0_12px_rgba(96,165,250,0.55)]',
  frame_mint: 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.55)]',
  frame_amber: 'ring-2 ring-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.55)]',
  frame_violet: 'ring-2 ring-violet-400 shadow-[0_0_14px_rgba(167,139,250,0.6)]',
};

interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  color?: string;
  frame?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'h-6 w-6', icon: 'h-3.5 w-3.5' },
  sm: { box: 'h-8 w-8', icon: 'h-4 w-4' },
  md: { box: 'h-10 w-10', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14', icon: 'h-7 w-7' },
  xl: { box: 'h-20 w-20', icon: 'h-9 w-9' },
};

export function Avatar({ name, avatarUrl, frame, size = 'md', className = '' }: AvatarProps) {
  const { box, icon } = SIZE_MAP[size];
  const frameRing = (frame && AVATAR_FRAME_CLASSES[frame]) || 'ring-1 ring-white/20';

  if (avatarUrl && !avatarUrl.startsWith('icon:')) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${box} shrink-0 rounded-full object-cover ${frameRing} ${className}`}
      />
    );
  }

  const preset = getPresetForUser(name, avatarUrl);
  const { Icon } = preset;

  return (
    <div
      style={{
        background: `linear-gradient(135deg, ${preset.from}, ${preset.to})`,
      }}
      className={`${box} flex shrink-0 items-center justify-center rounded-full text-white ${frameRing} shadow-inner ${className}`}
      aria-label={name}
      title={name}
    >
      <Icon className={icon} />
    </div>
  );
}
