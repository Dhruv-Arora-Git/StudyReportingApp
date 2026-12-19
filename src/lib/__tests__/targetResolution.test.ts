import { describe, expect, it } from 'vitest';
import { getTodayIst } from '../dateIst';
import { findScheduledTarget, resolveEffectiveTarget, type TargetHistoryRow } from '../targetResolution';

describe('targetResolution & 3:00 AM IST rollover', () => {
  const history: TargetHistoryRow[] = [
    { daily_target_hours: 8, effective_from: '2026-12-01', created_at: '2026-12-01T04:00:00Z' },
    { daily_target_hours: 7, effective_from: '2026-12-20', created_at: '2026-12-19T10:00:00Z' },
  ];

  it('keeps today target at 8h before 3:00 AM IST on 20 Dec and exposes scheduled 7h', () => {
    // 2026-12-20 02:59 IST = 2026-12-19 21:29 UTC -> active study day is still 2026-12-19
    const before3Am = getTodayIst(new Date('2026-12-19T21:29:00Z'));
    expect(before3Am).toBe('2026-12-19');

    expect(resolveEffectiveTarget(history, 8, before3Am)).toBe(8);
    expect(findScheduledTarget(history, before3Am)).toEqual(
      expect.objectContaining({ daily_target_hours: 7, effective_from: '2026-12-20' })
    );
  });

  it('automatically switches to 7h at 3:00 AM IST on 20 Dec without mutating profiles.daily_target_hours', () => {
    // 2026-12-20 03:00 IST = 2026-12-19 21:30 UTC -> active study day becomes 2026-12-20
    const at3Am = getTodayIst(new Date('2026-12-19T21:30:00Z'));
    expect(at3Am).toBe('2026-12-20');

    // Even if fallback (profiles.daily_target_hours) is still 8, target_history resolves 7
    expect(resolveEffectiveTarget(history, 8, at3Am)).toBe(7);
    expect(findScheduledTarget(history, at3Am)).toBeNull();
  });

  it('halves the effective target from target_history when Target Flex Pass is active', () => {
    expect(resolveEffectiveTarget(history, 8, '2026-12-19', true)).toBe(4);
    expect(resolveEffectiveTarget(history, 8, '2026-12-20', true)).toBe(3.5);
  });
});
