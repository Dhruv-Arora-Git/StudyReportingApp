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

export interface AvatarBackground {
  id: string;
  label: string;
  from: string;
  to: string;
}

export const AVATAR_BACKGROUNDS: AvatarBackground[] = [
  { id: 'crimson', label: 'Crimson', from: '#BE123C', to: '#FB7185' },
  { id: 'indigo', label: 'Indigo', from: '#4338CA', to: '#6366F1' },
  { id: 'emerald', label: 'Emerald', from: '#047857', to: '#34D399' },
  { id: 'ocean', label: 'Ocean', from: '#0369A1', to: '#38BDF8' },
  { id: 'amber', label: 'Solar', from: '#B45309', to: '#FBBF24' },
  { id: 'violet', label: 'Violet', from: '#6D28D9', to: '#C084FC' },
  { id: 'obsidian', label: 'Obsidian', from: '#1E293B', to: '#475569' },
  { id: 'rosegold', label: 'Rose Gold', from: '#9D174D', to: '#F59E0B' },
  { id: 'aurora', label: 'Aurora', from: '#0EA5E9', to: '#8B5CF6' },
  { id: 'nebula', label: 'Nebula', from: '#312E81', to: '#DB2777' },
  { id: 'cyber', label: 'Cyber Mint', from: '#0284C7', to: '#2DD4BF' },
  { id: 'midgold', label: 'Midnight Gold', from: '#0F172A', to: '#B45309' },
  { id: 'forest', label: 'Deep Forest', from: '#064E3B', to: '#10B981' },
  { id: 'burgundy', label: 'Burgundy', from: '#4C0519', to: '#E11D48' },
];

export interface SignatureFontOption {
  id: string;
  label: string;
  fontFamily: string;
  italic?: boolean;
}

export const SIGNATURE_FONTS: SignatureFontOption[] = [
  { id: 'script', label: 'Alex Brush', fontFamily: "'Alex Brush', cursive" },
  { id: 'brush', label: 'Allura', fontFamily: "'Allura', cursive" },
  { id: 'modern', label: 'Sacramento', fontFamily: "'Sacramento', cursive" },
  { id: 'amita', label: 'Amita Brush', fontFamily: "'Amita', cursive" },
  { id: 'cinzel', label: 'Cinzel', fontFamily: "'Cinzel', serif" },
  { id: 'serif', label: 'Cormorant', fontFamily: "'Cormorant Garamond', serif", italic: true },
  { id: 'baskerville', label: 'Baskerville', fontFamily: "'Libre Baskerville', serif" },
  { id: 'rozha', label: 'Rozha One', fontFamily: "'Rozha One', serif" },
  { id: 'yatra', label: 'Yatra One', fontFamily: "'Yatra One', system-ui" },
];

export interface SignatureFontColor {
  id: string;
  label: string;
  hex: string;
}

export const SIGNATURE_FONT_COLORS: SignatureFontColor[] = [
  { id: 'white', label: 'Pure White', hex: '#FFFFFF' },
  { id: 'gold', label: 'Champagne Gold', hex: '#FDE68A' },
  { id: 'cyan', label: 'Ice Cyan', hex: '#A5F3FC' },
  { id: 'rose', label: 'Soft Rose', hex: '#FECDD3' },
  { id: 'mint', label: 'Mint Glow', hex: '#A7F3D0' },
  { id: 'obsidian', label: 'Jet Black', hex: '#090D16' },
];

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getPresetForUser(name: string, avatarUrl?: string | null): AvatarPreset {
  if (avatarUrl && avatarUrl.startsWith('icon:')) {
    const raw = avatarUrl.slice(5);
    const [iconId, bgId] = raw.split('|');
    const found = AVATAR_PRESETS.find((p) => p.id === iconId);
    if (found) {
      if (bgId) {
        const bg = AVATAR_BACKGROUNDS.find((b) => b.id === bgId);
        if (bg) return { ...found, from: bg.from, to: bg.to };
      }
      return found;
    }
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

function FrameOverlay({ frame }: { frame: string }) {
  if (frame === 'frame_electric') {
    return (
      <>
        {/* Counter-rotating dual tech arcs */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="pointer-events-none absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)] avatar-spin-cw"
        >
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="65 40 25 40"
          />
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="pointer-events-none absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)] avatar-spin-ccw"
        >
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="#60A5FA"
            strokeOpacity="0.65"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="24 22 12 22"
          />
        </svg>
      </>
    );
  }

  if (frame === 'frame_mint') {
    return (
      <>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full avatar-sonar-mint"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full avatar-sonar-mint-delay"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full avatar-ring-mint"
        />
        {/* Organic twinkling mint firefly sparks drifting around the rim */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[4px] rounded-full avatar-spin-solar"
        >
          <span
            style={{ animationDelay: '0s', animationDuration: '1.7s' }}
            className="absolute top-0 left-[58%] h-1.5 w-1.5 rounded-full bg-emerald-200 shadow-[0_0_6px_#6ee7b7] avatar-twinkle"
          />
          <span
            style={{ animationDelay: '0.6s', animationDuration: '2.1s' }}
            className="absolute top-[28%] -right-0.5 h-1 w-1 rounded-full bg-teal-200 shadow-[0_0_5px_#5eead4] avatar-twinkle"
          />
          <span
            style={{ animationDelay: '1.1s', animationDuration: '1.9s' }}
            className="absolute bottom-[12%] right-[14%] h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_6px_#34d399] avatar-twinkle"
          />
          <span
            style={{ animationDelay: '0.35s', animationDuration: '2.3s' }}
            className="absolute -bottom-0.5 left-[34%] h-1 w-1 rounded-full bg-teal-100 shadow-[0_0_5px_#99f6e4] avatar-twinkle"
          />
          <span
            style={{ animationDelay: '1.45s', animationDuration: '1.8s' }}
            className="absolute top-[38%] -left-0.5 h-1.5 w-1.5 rounded-full bg-emerald-200 shadow-[0_0_6px_#6ee7b7] avatar-twinkle"
          />
        </span>
      </>
    );
  }

  if (frame === 'frame_amber') {
    return (
      <>
        {/* Evenly spaced rotating golden starburst rays (24 ticks around r=46) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="pointer-events-none absolute -inset-[4px] h-[calc(100%+8px)] w-[calc(100%+8px)] avatar-spin-solar"
        >
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="3"
            strokeDasharray="3 9.04"
            strokeLinecap="round"
          />
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="#FDE047"
            strokeWidth="2.5"
          />
        </svg>
      </>
    );
  }

  if (frame === 'frame_violet') {
    return (
      <>
        {/* Outer rotating 8-point cyber-prism lattice */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="pointer-events-none absolute -inset-[5px] h-[calc(100%+10px)] w-[calc(100%+10px)] avatar-spin-solar"
        >
          <defs>
            <linearGradient id="violetPrismGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="50%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <polygon
            points="50,2 84,16 98,50 84,84 50,98 16,84 2,50 16,16"
            fill="none"
            stroke="url(#violetPrismGrad)"
            strokeOpacity="0.7"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="2" r="2.2" fill="#E879F9" />
          <circle cx="98" cy="50" r="2.2" fill="#38BDF8" />
          <circle cx="50" cy="98" r="2.2" fill="#E879F9" />
          <circle cx="2" cy="50" r="2.2" fill="#38BDF8" />
        </svg>

        {/* Inner counter-rotating dual plasma arcs */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="pointer-events-none absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)] avatar-spin-ccw"
        >
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke="#A855F7"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="75 66"
          />
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="30 111"
            strokeDashoffset="-88"
          />
        </svg>

        {/* Fast inner neon core ring */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full avatar-ring-violet"
        />
      </>
    );
  }

  return null;
}

const FRAME_GLOW: Record<string, string> = {
  frame_electric: 'avatar-glow-electric',
  frame_mint: '',
  frame_amber: 'avatar-glow-amber',
  frame_violet: 'avatar-glow-violet',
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
  xs: { box: 'h-6 w-6', icon: 'h-3.5 w-3.5', sigText: 'text-[10px]' },
  sm: { box: 'h-8 w-8', icon: 'h-4 w-4', sigText: 'text-[13px]' },
  md: { box: 'h-10 w-10', icon: 'h-5 w-5', sigText: 'text-base' },
  lg: { box: 'h-14 w-14', icon: 'h-7 w-7', sigText: 'text-xl' },
  xl: { box: 'h-20 w-20', icon: 'h-9 w-9', sigText: 'text-3xl' },
};

export function Avatar({ name, avatarUrl, frame, size = 'md', className = '' }: AvatarProps) {
  const { box, icon, sigText } = SIZE_MAP[size];
  const hasFrame = Boolean(frame && frame in FRAME_GLOW);

  const core = (() => {
    if (avatarUrl && avatarUrl.startsWith('sig:')) {
      const [fontId, bgId, colorId] = avatarUrl.slice(4).split('|');
      const font = SIGNATURE_FONTS.find((f) => f.id === fontId) ?? SIGNATURE_FONTS[0];
      const bg = AVATAR_BACKGROUNDS.find((b) => b.id === bgId) ?? AVATAR_BACKGROUNDS[1];
      const fg = SIGNATURE_FONT_COLORS.find((c) => c.id === colorId) ?? SIGNATURE_FONT_COLORS[0];
      const initials = getInitials(name);
      return (
        <div
          style={{
            background: `linear-gradient(135deg, ${bg.from}, ${bg.to})`,
            fontFamily: font.fontFamily,
            fontStyle: font.italic ? 'italic' : 'normal',
            color: fg.hex,
          }}
          className={`${box} flex shrink-0 items-center justify-center rounded-full font-bold tracking-wide ${
            hasFrame ? '' : 'ring-1 ring-white/20'
          } shadow-inner select-none ${className}`}
          aria-label={name}
          title={name}
        >
          <span className={`${sigText} leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]`}>
            {initials}
          </span>
        </div>
      );
    }

    if (avatarUrl && !avatarUrl.startsWith('icon:')) {
      return (
        <img
          src={avatarUrl}
          alt={name}
          className={`${box} shrink-0 rounded-full object-cover ${hasFrame ? '' : 'ring-1 ring-white/20'} ${className}`}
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
        className={`${box} flex shrink-0 items-center justify-center rounded-full text-white ${
          hasFrame ? '' : 'ring-1 ring-white/20'
        } shadow-inner ${className}`}
        aria-label={name}
        title={name}
      >
        <Icon className={icon} />
      </div>
    );
  })();

  if (!hasFrame || !frame) return core;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full p-[2.5px] ${FRAME_GLOW[frame]}`}
    >
      <FrameOverlay frame={frame} />
      <div className="relative z-10 rounded-full bg-[#0A0D14] p-[1.5px]">{core}</div>
    </div>
  );
}
