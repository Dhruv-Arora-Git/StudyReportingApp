import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../../pages/DashboardPage';
import * as api from '../../lib/api';

const pushToastMock = vi.fn();

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'u1',
      email: 'rahul@example.com',
      full_name: 'Rahul Sharma',
      prep_category: 'full_time',
      daily_target_hours: 8,
      target_exam: 'GATE',
      avatar_url: null,
      avatar_color: '#6366F1',
      role: 'student',
      status: 'approved',
      rejection_reason: null,
      is_active: true,
      sparks_balance: 500,
      lifetime_sparks: 500,
      current_streak: 4,
      longest_streak: 4,
      total_study_hours: 40,
      approved_at: null,
      approved_by: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-19T00:00:00Z',
    },
    scheduledTarget: {
      daily_target_hours: 7,
      effective_from: '2099-01-01',
    },
    refreshProfile: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ pushToast: pushToastMock }),
}));

describe('DashboardPage target change guardrails', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushToastMock.mockReset();
    vi.spyOn(api, 'fetchMyReportsInRange').mockResolvedValue([]);
    vi.spyOn(api, 'fetchLeaderboard').mockResolvedValue([]);
    vi.spyOn(api, 'fetchMySickDays').mockResolvedValue([]);
    vi.spyOn(api, 'fetchDailyAchievement').mockResolvedValue(null);
  });

  it('rejects targets below 2h and shows next-day 3:00 AM IST notice on valid change', async () => {
    const updateSpy = vi.spyOn(api, 'updateOwnProfile').mockResolvedValue({
      id: 'u1',
      email: 'rahul@example.com',
      full_name: 'Rahul Sharma',
      prep_category: 'full_time',
      daily_target_hours: 8,
      target_exam: 'GATE',
      avatar_url: null,
      avatar_color: '#6366F1',
      role: 'student',
      status: 'approved',
      rejection_reason: null,
      is_active: true,
      sparks_balance: 500,
      current_streak: 4,
      longest_streak: 4,
      total_study_hours: 40,
      approved_at: null,
      approved_by: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-19T00:00:00Z',
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Target$/i })).toBeInTheDocument();
      expect(screen.getByText(/Scheduled: 7h starting/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Target$/i }));
    expect(screen.getAllByText(/Changes take effect tomorrow at 3:00 AM IST/i).length).toBeGreaterThanOrEqual(1);

    const targetInput = screen.getByLabelText('Daily Target (hrs)') as HTMLInputElement;
    expect(targetInput.value).toBe('7');
    const modalForm = targetInput.closest('form')!;

    // Test < 2h rejection
    fireEvent.change(targetInput, { target: { value: '1' } });
    fireEvent.submit(modalForm);

    await waitFor(() => {
      expect(pushToastMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Invalid target',
          message: 'Enter between 2 and 18 hours.',
          variant: 'error',
        })
      );
      expect(updateSpy).not.toHaveBeenCalled();
    });

    // Test valid target change (6h) -> shows next-day 3:00 AM IST message
    fireEvent.change(targetInput, { target: { value: '6' } });
    fireEvent.submit(modalForm);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ dailyTargetHours: 6 })
      );
      expect(pushToastMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Profile updated',
          message: 'New target takes effect tomorrow at 3:00 AM IST.',
          variant: 'success',
        })
      );
    });
  });
});
