import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Trophy,
  LayoutDashboard,
  PlusCircle,
  Sparkles,
  ShieldCheck,
  LogOut,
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
    { to: '/sparks', label: 'Rewards', mobileLabel: 'Rewards', icon: Sparkles },
  ];

  if (profile?.role === 'admin') {
    navItems.push({ to: '/admin', label: 'Admin', mobileLabel: 'Admin', icon: ShieldCheck });
  }

  return (
    <div className="min-h-screen text-zinc-100 flex flex-col">
      {/* Crisp Glass Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0D12]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-7">
            <Link to="/leaderboard" className="flex items-center gap-2 group shrink-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-zinc-950 shadow-md shadow-emerald-500/20 transition-transform duration-200 group-hover:scale-105">
                <Trophy className="h-4 w-4" />
              </div>
              <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap">
                Study League
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-150 ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {profile && (
            <div className="flex items-center gap-2.5">
              <Link
                to="/sparks"
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900 px-2.5 sm:px-3 py-1 text-xs font-semibold text-zinc-200 hover:border-white/20 transition-colors whitespace-nowrap shrink-0"
                title="View SPARKS & Badges"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span className="font-mono-num">
                  {profile.sparks_balance.toLocaleString('en-US')}
                  <span className="hidden sm:inline"> SPARKS</span>
                </span>
              </Link>

              <Link
                to={`/students/${profile.id}`}
                className="flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900 py-1 pl-1 pr-3 hover:border-white/20 transition-colors"
                title="View your public profile"
              >
                <Avatar
                  name={profile.full_name}
                  avatarUrl={profile.avatar_url}
                  color={profile.avatar_color}
                  size="xs"
                />
                <span className="hidden lg:inline text-sm font-medium text-zinc-200 max-w-[120px] truncate">
                  {profile.full_name.split(' ')[0]}
                </span>
                <User className="h-3.5 w-3.5 text-zinc-400 lg:hidden" />
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl p-2 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-white/[0.08] bg-[#0B0D12]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="flex items-center justify-around px-1.5 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'text-zinc-500 hover:text-zinc-300'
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
