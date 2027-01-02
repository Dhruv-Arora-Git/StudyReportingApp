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

const FRAME_EFFECTS: Record<
  string,
  { ringClass: string; glowClass: string; sonar?: boolean; orbit?: boolean }
> = {
  frame_electric: {
    ringClass: 'avatar-ring-electric',
    glowClass: 'avatar-glow-electric',
  },
  frame_mint: {
    ringClass: 'avatar-ring-mint',
    glowClass: '',
    sonar: true,
  },
  frame_amber: {
    ringClass: 'avatar-ring-amber',
    glowClass: 'avatar-glow-amber',
  },
  frame_violet: {
    ringClass: 'avatar-ring-violet',
    glowClass: 'avatar-glow-violet',
    orbit: true,
  },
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
  const effect = frame ? FRAME_EFFECTS[frame] : undefined;

  const core =
    avatarUrl && !avatarUrl.startsWith('icon:') ? (
      <img
        src={avatarUrl}
        alt={name}
        className={`${box} shrink-0 rounded-full object-cover ${effect ? '' : 'ring-1 ring-white/20'} ${className}`}
      />
    ) : (() => {
      const preset = getPresetForUser(name, avatarUrl);
      const { Icon } = preset;
      return (
        <div
          style={{
            background: `linear-gradient(135deg, ${preset.from}, ${preset.to})`,
          }}
          className={`${box} flex shrink-0 items-center justify-center rounded-full text-white ${
            effect ? '' : 'ring-1 ring-white/20'
          } shadow-inner ${className}`}
          aria-label={name}
          title={name}
        >
          <Icon className={icon} />
        </div>
      );
    })();

  if (!effect) return core;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full p-[2.5px] ${effect.glowClass}`}
    >
      {effect.sonar && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full avatar-sonar-mint"
        />
      )}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-full ${effect.ringClass}`}
      >
        {effect.orbit && (
          <span className="absolute -top-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-cyan-300 shadow-[0_0_6px_#67e8f9]" />
        )}
      </span>
      <div className="relative z-10 rounded-full bg-[#0A0D14] p-[1.5px]">{core}</div>
    </div>
  );
}
