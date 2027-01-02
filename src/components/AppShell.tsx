import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Trophy,
  LayoutDashboard,
  PlusCircle,
  Sparkles,
  ShieldCheck,
  LogOut,
  Flame,
  GraduationCap,
  BookOpen,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Avatar } from './Avatar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const navItems = [
    { to: '/leaderboard', label: 'Leaderboard', mobileLabel: 'Ranks', icon: Trophy },
    { to: '/dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
    { to: '/reports', label: 'Log Study', mobileLabel: 'Log', icon: PlusCircle },
    { to: '/sparks', label: 'Rewards & Badges', mobileLabel: 'Rewards', icon: Sparkles },
    { to: '/profile', label: 'My Profile', mobileLabel: 'Profile', icon: User },
    { to: '/guide', label: 'Rulebook', mobileLabel: 'Guide', icon: BookOpen },
  ];

  if (profile?.role === 'admin') {
    navItems.push({ to: '/admin', label: 'Admin Panel', mobileLabel: 'Admin', icon: ShieldCheck });
  }

  return (
    <div className="min-h-screen text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Left Sidebar Workspace */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-screen border-r border-white/[0.07] bg-[#0D111A]">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-white/[0.06]">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500 text-white shadow-md shadow-blue-500/25">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block font-display text-base font-bold tracking-tight text-white">
              Study League
            </span>
            <span className="block text-[11px] text-slate-400">Aspirant Workspace</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-blue-500/12 text-blue-300 border-l-2 border-blue-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Pinned Student Card at Bottom of Sidebar */}
        {profile && (
          <div className="border-t border-white/[0.06] p-3 space-y-2.5">
            <Link
              to="/profile"
              className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5 hover:border-blue-400/30 transition-colors"
            >
              <Avatar
                name={profile.full_name}
                avatarUrl={profile.avatar_url}
                color={profile.avatar_color}
                frame={profile.equipped_frame}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{profile.full_name}</p>
                <p className="truncate text-[11px] text-slate-400">{profile.target_exam}</p>
              </div>
            </Link>

            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-amber-300">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  {profile.current_streak}d
                </span>
                <Link
                  to="/sparks"
                  className="inline-flex items-center gap-1 font-mono-num font-semibold text-emerald-300 hover:text-emerald-200"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {profile.sparks_balance.toLocaleString('en-US')}
                </Link>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex h-13 sm:h-14 items-center justify-between border-b border-white/[0.07] bg-[#0D111A]/90 px-3 sm:px-4 backdrop-blur-xl md:hidden">
        <Link to="/leaderboard" className="flex items-center gap-2 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500 text-white">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="font-display text-sm font-bold text-white whitespace-nowrap">
            Study League
          </span>
        </Link>

        {profile && (
          <div className="flex items-center gap-2">
            <Link
              to="/sparks"
              className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-emerald-300 whitespace-nowrap"
            >
              <Sparkles className="h-3 w-3" />
              <span className="font-mono-num">{profile.sparks_balance.toLocaleString('en-US')}</span>
            </Link>
            <Link to="/profile">
              <Avatar
                name={profile.full_name}
                avatarUrl={profile.avatar_url}
                color={profile.avatar_color}
                frame={profile.equipped_frame}
                size="xs"
              />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-1.5 text-slate-400 hover:text-rose-300"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-2.5 py-4 sm:px-5 md:py-7 pb-24 md:pb-12 lg:px-6">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-white/[0.08] bg-[#0D111A]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="flex items-center justify-around px-1.5 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 rounded-xl px-1.5 sm:px-3 py-1.5 text-[10px] sm:text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-500/15 text-blue-300 font-semibold'
                      : 'text-slate-500 hover:text-slate-300'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.mobileLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
