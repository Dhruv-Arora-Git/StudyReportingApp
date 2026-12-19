import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Square, RotateCcw, Timer } from 'lucide-react';
import { getCurrentTimeIst } from '../lib/dateIst';

type TimerMode = 'stopwatch' | 'pomodoro';

interface PersistedTimerState {
  mode: TimerMode;
  pomodoroMinutes: 25 | 50;
  running: boolean;
  startedAtMs: number | null;
  accumulatedMs: number;
  sessionStartTimeIst: string | null;
}

const STORAGE_KEY = 'study_league_live_timer_v1';

function loadSavedTimer(): PersistedTimerState {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as PersistedTimerState;
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: 'stopwatch',
    pomodoroMinutes: 50,
    running: false,
    startedAtMs: null,
    accumulatedMs: 0,
    sessionStartTimeIst: null,
  };
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface StudyTimerProps {
  onApplyDuration: (payload: { hours: number; minutes: number; sessionTimeIst: string }) => void;
}

export function StudyTimer({ onApplyDuration }: StudyTimerProps) {
  const [state, setState] = useState<PersistedTimerState>(() => loadSavedTimer());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const chimePlayedRef = useRef(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [state.running]);

  const elapsedMs =
    state.accumulatedMs + (state.running && state.startedAtMs ? Math.max(0, nowMs - state.startedAtMs) : 0);

  const targetMs = state.pomodoroMinutes * 60 * 1000;
  const displayMs =
    state.mode === 'pomodoro' ? Math.max(0, targetMs - elapsedMs) : elapsedMs;

  // Soft chime when Pomodoro reaches 00:00:00
  useEffect(() => {
    if (state.mode === 'pomodoro' && state.running && elapsedMs >= targetMs && !chimePlayedRef.current) {
      chimePlayedRef.current = true;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 587.33;
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.6);
        }
      } catch {
        // audio optional
      }
    }
  }, [state.mode, state.running, elapsedMs, targetMs]);

  const handleStart = () => {
    chimePlayedRef.current = false;
    const now = Date.now();
    setNowMs(now);
    setState((prev) => ({
      ...prev,
      running: true,
      startedAtMs: now,
      sessionStartTimeIst: prev.sessionStartTimeIst ?? getCurrentTimeIst(new Date(now)),
    }));
  };

  const handlePause = () => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      running: false,
      accumulatedMs:
        prev.accumulatedMs + (prev.startedAtMs ? Math.max(0, now - prev.startedAtMs) : 0),
      startedAtMs: null,
    }));
  };

  const handleReset = () => {
    chimePlayedRef.current = false;
    setState((prev) => ({
      ...prev,
      running: false,
      startedAtMs: null,
      accumulatedMs: 0,
      sessionStartTimeIst: null,
    }));
  };

  const handleUseAndStop = () => {
    const totalMinutes = Math.max(1, Math.round(elapsedMs / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const sessionTimeIst = state.sessionStartTimeIst ?? getCurrentTimeIst();
    onApplyDuration({ hours, minutes, sessionTimeIst });
    handleReset();
  };

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
            <Timer className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                Live Study Timer
              </h2>
              {state.running && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Running
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Auto-fills Hours, Minutes &amp; Start Time when you stop
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#0A0D14] p-1 border border-white/[0.07] text-xs">
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, mode: 'stopwatch' }))}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                state.mode === 'stopwatch' ? 'bg-blue-500 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Stopwatch
            </button>
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, mode: 'pomodoro' }))}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                state.mode === 'pomodoro' ? 'bg-blue-500 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Pomodoro
            </button>
          </div>

          {state.mode === 'pomodoro' && (
            <div className="inline-flex rounded-lg bg-[#0A0D14] p-1 border border-white/[0.07] text-xs">
              {([25, 50] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={state.running}
                  onClick={() => setState((p) => ({ ...p, pomodoroMinutes: m }))}
                  className={`rounded-md px-2 py-1 font-mono-num font-medium transition-colors disabled:opacity-60 ${
                    state.pomodoroMinutes === m ? 'bg-blue-500/20 text-blue-300' : 'text-slate-400'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Clock & Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0A0D14] px-4 py-3">
        <span className="font-mono-num text-2xl sm:text-3xl font-bold tracking-tight text-white">
          {formatClock(displayMs)}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {!state.running ? (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-400 transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{elapsedMs > 0 ? 'Resume' : 'Start'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePause}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>
          )}

          {elapsedMs > 0 && (
            <>
              <button
                type="button"
                onClick={handleUseAndStop}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Use &amp; Stop</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors"
                title="Reset timer"
                aria-label="Reset timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
