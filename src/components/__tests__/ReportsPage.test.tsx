import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ReportsPage } from '../../pages/ReportsPage';
import * as api from '../../lib/api';

const pushToastMock = vi.fn();

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'u1',
      full_name: 'Rahul Sharma',
      role: 'student',
      status: 'approved',
      is_active: true,
      daily_target_hours: 8,
      sparks_balance: 100,
      current_streak: 2,
    },
    refreshProfile: vi.fn(),
  }),
}));

vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ pushToast: pushToastMock }),
}));

describe('ReportsPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(api, 'fetchMyReports').mockResolvedValue([
      {
        id: 'r1',
        user_id: 'u1',
        study_date: '2026-12-18',
        duration_minutes: 60,
        duration_hours: 1,
        subject: 'Engineering Mathematics',
        description: 'Linear Algebra',
        notes: null,
        session_time: '10:00:00',
        created_at: '2026-12-18T04:30:00Z',
        updated_at: '2026-12-18T04:30:00Z',
      },
    ]);
    vi.spyOn(api, 'fetchMySickDays').mockResolvedValue([]);
    vi.spyOn(api, 'fetchAppSettings').mockResolvedValue({
      id: 1,
      sparks_per_hour: 10,
      sparks_per_report: 5,
      sparks_daily_target_bonus: 20,
      sparks_streak_7: 50,
      sparks_streak_15: 100,
      sparks_streak_30: 250,
      sparks_streak_100: 500,
      sparks_missed_penalty: 20,
      report_edit_window_hours: 48,
      max_backdate_days: 3,
      updated_at: '2026-12-18T00:00:00Z',
    });
    vi.spyOn(api, 'fetchDailyAchievement').mockResolvedValue(null);
    vi.spyOn(api, 'fetchUserEarnedBadges').mockResolvedValue([]);
  });

  it('defaults hours to 0, supports +1h chip, saved subject chips, and optional submission', async () => {
    const createSpy = vi.spyOn(api, 'createStudyReport').mockResolvedValue({
      id: 'r2',
      user_id: 'u1',
      study_date: '2026-12-19',
      duration_minutes: 90,
      duration_hours: 1.5,
      subject: 'Engineering Mathematics',
      description: 'Study session',
      notes: null,
      session_time: '12:00:00',
      created_at: '2026-12-19T06:30:00Z',
      updated_at: '2026-12-19T06:30:00Z',
    });

    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    const hoursInput = screen.getByLabelText('Hours') as HTMLInputElement;
    expect(hoursInput.value).toBe('0');

    // Quick duration chips: +1h and +30m = 90m
    fireEvent.click(screen.getByRole('button', { name: '+1h' }));
    fireEvent.click(screen.getByRole('button', { name: '+30m' }));

    await waitFor(() => {
      expect(screen.getByText('1h 30m')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Engineering Mathematics' })).toBeInTheDocument();
    });

    // Click saved subject chip, leave description empty (optional)
    fireEvent.click(screen.getByRole('button', { name: 'Engineering Mathematics' }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Study Report/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          duration_minutes: 90,
          subject: 'Engineering Mathematics',
          description: 'Study session',
        })
      );
    });
  });

  it('saves standalone Today Achievements independently', async () => {
    const upsertSpy = vi.spyOn(api, 'upsertDailyAchievement').mockResolvedValue({
      id: 'da1',
      user_id: 'u1',
      study_date: '2026-12-19',
      content: 'Scored 82% in mock',
      created_at: '2026-12-19T06:30:00Z',
      updated_at: '2026-12-19T06:30:00Z',
    });

    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    const achInput = screen.getByPlaceholderText(/Finished Linear Algebra PYQs/i);
    fireEvent.change(achInput, { target: { value: 'Scored 82% in mock' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Achievements/i }));

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith('u1', expect.any(String), 'Scored 82% in mock');
    });
  });

  it('locks study date and sick day date inputs and rejects backdated API calls', async () => {
    const { container } = render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    expect(container.querySelectorAll('input[type="date"]').length).toBe(0);
    expect(screen.getByText(/Locked to today's study day \(resets 3:00 AM IST\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Missed a past day\? Use a Missed-Report Waiver in/i)).toBeInTheDocument();

    await expect(
      api.createStudyReport({
        user_id: 'u1',
        study_date: '2020-01-01',
        duration_minutes: 60,
        subject: 'Math',
        description: 'Backdated',
        session_time: '10:00:00',
      })
    ).rejects.toThrow(/Backdated and future study logs are not allowed/i);

    await expect(
      api.declareSickDay({
        user_id: 'u1',
        sick_date: '2020-01-01',
        reason: 'Backdated',
      })
    ).rejects.toThrow(/Backdated and future sick days are not allowed/i);
  });

  it('rejects minutes >= 60 and durations exceeding 18 hours', async () => {
    const createSpy = vi.spyOn(api, 'createStudyReport');
    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    const hoursInput = screen.getByLabelText('Hours') as HTMLInputElement;
    const minsInput = screen.getByLabelText('Minutes') as HTMLInputElement;
    const form = hoursInput.closest('form')!;

    // Bypass HTML5 min/max via direct fireEvent.submit on form with minutes = 75
    fireEvent.change(hoursInput, { target: { value: '1' } });
    fireEvent.change(minsInput, { target: { value: '75' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(pushToastMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Invalid duration',
          message: 'Hours must be 0–18 and Minutes must be 0–59.',
          variant: 'error',
        })
      );
      expect(createSpy).not.toHaveBeenCalled();
    });

    // Test 18h 15m (> 1080m)
    fireEvent.change(hoursInput, { target: { value: '18' } });
    fireEvent.change(minsInput, { target: { value: '15' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(pushToastMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Invalid duration',
          message: 'Study duration must be between 1 minute and 18 hours (1080 minutes).',
          variant: 'error',
        })
      );
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  it('supports reporting for yesterday at 50 SPARKS cost with 0 SPARKS earned', async () => {
    const yesterdaySpy = vi.spyOn(api, 'submitYesterdayStudyReport').mockResolvedValue({
      id: 'r-yest',
      user_id: 'u1',
      study_date: '2026-12-18',
      duration_minutes: 240,
      duration_hours: 4,
      subject: 'Physics',
      description: 'Late log',
      notes: null,
      session_time: '22:00:00',
      is_late_log: true,
      created_at: '2026-12-19T06:30:00Z',
      updated_at: '2026-12-19T06:30:00Z',
    });
    const createSpy = vi.spyOn(api, 'createStudyReport');

    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Yesterday \(-50 SPARKS\)/i }));

    expect(screen.getByText(/Costs 50 SPARKS/i)).toBeInTheDocument();
    expect(screen.getByText(/No SPARKS are awarded for yesterday's report/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+2h' }));
    fireEvent.click(screen.getByRole('button', { name: '+2h' }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Yesterday Report \(-50 SPARKS\)/i }));

    await waitFor(() => {
      expect(yesterdaySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          duration_minutes: 240,
        })
      );
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  it('blocks yesterday report when combined yesterday duration exceeds 18 hours', async () => {
    const { shiftIstDate, getTodayIst } = await import('../../lib/dateIst');
    const yest = shiftIstDate(getTodayIst(), -1);
    vi.spyOn(api, 'fetchMyReports').mockResolvedValue([
      {
        id: 'r-existing-yest',
        user_id: 'u1',
        study_date: yest,
        duration_minutes: 960,
        duration_hours: 16,
        subject: 'Math',
        description: 'Long session',
        notes: null,
        session_time: '10:00:00',
        created_at: '2026-12-18T10:00:00Z',
        updated_at: '2026-12-18T10:00:00Z',
      },
    ]);
    const yesterdaySpy = vi.spyOn(api, 'submitYesterdayStudyReport');

    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Long session')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Yesterday \(-50 SPARKS\)/i }));
    fireEvent.click(screen.getByRole('button', { name: '+2h' }));
    fireEvent.click(screen.getByRole('button', { name: '+1h' }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Yesterday Report \(-50 SPARKS\)/i }));

    await waitFor(() => {
      expect(pushToastMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Daily limit reached',
          message: expect.stringMatching(/yesterday cannot exceed 18 hours/i),
          variant: 'error',
        })
      );
      expect(yesterdaySpy).not.toHaveBeenCalled();
    });
  });
});
