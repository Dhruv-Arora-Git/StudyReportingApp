import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { StudyTimer } from '../StudyTimer';

describe('StudyTimer', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T06:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts elapsed stopwatch time and fills form on Use & Stop', () => {
    const onApply = vi.fn();
    render(<StudyTimer onApplyDuration={onApply} />);

    fireEvent.click(screen.getByRole('button', { name: /Start/i }));

    act(() => {
      vi.setSystemTime(new Date('2026-12-19T07:30:00Z'));
      vi.advanceTimersByTime(600);
    });

    fireEvent.click(screen.getByRole('button', { name: /Use & Stop/i }));

    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        hours: 1,
        minutes: 30,
      })
    );
  });

  it('switches to Pomodoro mode and allows 25m / 50m preset', () => {
    render(<StudyTimer onApplyDuration={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Pomodoro' }));
    fireEvent.click(screen.getByRole('button', { name: '25m' }));

    expect(screen.getByText('00:25:00')).toBeInTheDocument();
  });
});
