import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LeaderboardPage } from '../../pages/LeaderboardPage';
import * as api from '../../lib/api';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'u1',
      full_name: 'Rahul Sharma',
      role: 'student',
      status: 'approved',
      is_active: true,
      daily_target_hours: 9,
      sparks_balance: 1250,
      current_streak: 12,
    },
  }),
}));

vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ pushToast: vi.fn() }),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    channel: () => ({
      on: function () {
        return this;
      },
      subscribe: () => ({}),
    }),
    removeChannel: vi.fn(),
  },
}));

describe('LeaderboardPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api, 'fetchReactionsForDate').mockResolvedValue([]);
  });

  it('renders daily hours/target, supports % of Target toggle, expandable rows, and weekly mode', async () => {
    const spy = vi.spyOn(api, 'fetchLeaderboard').mockImplementation(async ({ mode }) => [
      {
        rank: 1,
        user_id: 'u1',
        full_name: 'Rahul Sharma',
        avatar_url: null,
        avatar_color: '#6366F1',
        prep_category: 'full_time',
        target_exam: 'GATE',
        period_hours: mode === 'daily' ? 8 : 48.5,
        daily_target_hours: mode === 'daily' ? 9 : null,
        completion_pct: mode === 'daily' ? 88.9 : null,
        current_streak: 12,
        longest_streak: 15,
        total_study_hours: 320,
        sparks_balance: 1250,
        is_sick_today: false,
        badges: [
          {
            id: 'ON_FIRE',
            name: 'ON FIRE',
            description: '7-day streak',
            category: 'streak',
            icon_key: 'fire',
            earned_date: '2026-12-10',
          },
        ],
      },
      {
        rank: 2,
        user_id: 'u2',
        full_name: 'Ananya Verma',
        avatar_url: null,
        avatar_color: '#10B981',
        prep_category: 'job_prep',
        target_exam: 'AAI ATC',
        period_hours: mode === 'daily' ? 5 : 30,
        daily_target_hours: mode === 'daily' ? 5 : null,
        completion_pct: mode === 'daily' ? 100 : null,
        current_streak: 7,
        longest_streak: 7,
        total_study_hours: 120,
        sparks_balance: 600,
        is_sick_today: false,
        badges: [],
      },
    ]);

    vi.spyOn(api, 'fetchDayStudyReportsForUser').mockResolvedValue([
      {
        id: 'rep-1',
        user_id: 'u1',
        study_date: '2026-12-19',
        duration_minutes: 120,
        duration_hours: 2,
        subject: 'Thermodynamics',
        description: 'Entropy & Cycles',
        notes: null,
        session_time: '09:00:00',
        created_at: '2026-12-19T03:30:00Z',
        updated_at: '2026-12-19T03:30:00Z',
      },
    ]);

    render(
      <MemoryRouter>
        <LeaderboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Rahul Sharma')).toBeInTheDocument();
      expect(screen.getByText('/ 9h')).toBeInTheDocument();
      expect(screen.getByText('88.9%')).toBeInTheDocument();
    });

    // Toggle to % of Target: Ananya (100%) moves ahead of Rahul (88.9%)
    fireEvent.click(screen.getByRole('button', { name: '% of Target' }));
    const buttons = screen.getAllByRole('button');
    const ananyaIdx = buttons.findIndex((b) => b.textContent?.includes('Ananya Verma'));
    const rahulIdx = buttons.findIndex((b) => b.textContent?.includes('Rahul Sharma'));
    expect(ananyaIdx).toBeLessThan(rahulIdx);

    // Expand Rahul's row to see logged subjects and reactions
    fireEvent.click(screen.getByText('Rahul Sharma'));
    await waitFor(() => {
      expect(screen.getByText('Thermodynamics')).toBeInTheDocument();
      expect(screen.getByText('View Full Profile')).toBeInTheDocument();
    });

    // Switch to Weekly
    fireEvent.click(screen.getByRole('button', { name: 'Weekly' }));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ mode: 'weekly' }));
      expect(screen.getAllByText('48.5 hrs').length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText('/ 9h')).not.toBeInTheDocument();
    });
  });

  it('marks students who did not report yesterday with the red breathing tint', async () => {
    vi.spyOn(api, 'fetchLeaderboard').mockResolvedValue([
      {
        rank: 1,
        user_id: 'u1',
        full_name: 'Rahul Sharma',
        avatar_url: null,
        avatar_color: '#6366F1',
        prep_category: 'full_time',
        target_exam: 'GATE',
        period_hours: 8,
        daily_target_hours: 9,
        completion_pct: 88.9,
        current_streak: 12,
        longest_streak: 15,
        total_study_hours: 320,
        sparks_balance: 1250,
        is_sick_today: false,
        badges: [],
      },
      {
        rank: 2,
        user_id: 'u2',
        full_name: 'Ananya Verma',
        avatar_url: null,
        avatar_color: '#10B981',
        prep_category: 'job_prep',
        target_exam: 'AAI ATC',
        period_hours: 0,
        daily_target_hours: 5,
        completion_pct: 0,
        current_streak: 0,
        longest_streak: 7,
        total_study_hours: 120,
        sparks_balance: 600,
        is_sick_today: false,
        badges: [],
      },
      {
        rank: 3,
        user_id: 'u3',
        full_name: 'Vikram Singh',
        avatar_url: null,
        avatar_color: '#F59E0B',
        prep_category: 'full_time',
        target_exam: 'SSC CGL',
        period_hours: 0,
        daily_target_hours: 8,
        completion_pct: 0,
        current_streak: 5,
        longest_streak: 5,
        total_study_hours: 90,
        sparks_balance: 400,
        is_sick_today: true,
        badges: [],
      },
    ]);

    render(
      <MemoryRouter>
        <LeaderboardPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Yesterday' }));

    await waitFor(() => {
      const ananyaCard = screen.getByText('Ananya Verma').closest('.leaderboard-row-missed');
      expect(ananyaCard).not.toBeNull();
      const rahulCard = screen.getByText('Rahul Sharma').closest('.leaderboard-row-1');
      expect(rahulCard).not.toBeNull();
      const vikramMissed = screen.getByText('Vikram Singh').closest('.leaderboard-row-missed');
      expect(vikramMissed).toBeNull();
    });
  });
});
