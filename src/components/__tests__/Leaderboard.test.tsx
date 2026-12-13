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
  });

  it('renders daily hours/target and hides daily target in weekly mode', async () => {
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
    ]);

    render(
      <MemoryRouter>
        <LeaderboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Rahul Sharma')).toBeInTheDocument();
      expect(screen.getByText('/ 9 hrs')).toBeInTheDocument();
      expect(screen.getByText('88.9%')).toBeInTheDocument();
    });

    // Switch to Weekly
    fireEvent.click(screen.getByRole('button', { name: 'Weekly' }));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ mode: 'weekly' }));
      expect(screen.getAllByText('48.5 hours').length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText('/ 9 hrs')).not.toBeInTheDocument();
    });
  });
});
