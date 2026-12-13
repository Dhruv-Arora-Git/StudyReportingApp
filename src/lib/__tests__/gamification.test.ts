import { describe, expect, it } from 'vitest';
import {
  formatPrepCategory,
  formatSparks,
  getInitials,
  getPerformanceTheme,
  getStreakMilestoneProgress,
} from '../gamification';

describe('gamification helpers', () => {
  it('assigns exact daily performance colors', () => {
    expect(getPerformanceTheme(0, 8).tone).toBe('grey');
    expect(getPerformanceTheme(3.5, 8).tone).toBe('red'); // 43.75% < 50%
    expect(getPerformanceTheme(4, 8).tone).toBe('yellow'); // 50%
    expect(getPerformanceTheme(6, 8).tone).toBe('blue'); // 75%
    expect(getPerformanceTheme(8, 8).tone).toBe('green'); // 100%
    expect(getPerformanceTheme(10, 8).tone).toBe('green'); // 125%
  });

  it('formats SPARKS balance and category labels cleanly', () => {
    expect(formatSparks(2450)).toBe('2,450 SPARKS');
    expect(formatPrepCategory('full_time')).toBe('Full-time Preparation');
    expect(formatPrepCategory('job_prep')).toBe('Job + Preparation');
  });

  it('calculates streak milestone progress accurately', () => {
    expect(getStreakMilestoneProgress(0)).toEqual({
      achieved: [],
      nextMilestone: 7,
      progressPct: 0,
    });
    expect(getStreakMilestoneProgress(11)).toEqual({
      achieved: [7],
      nextMilestone: 15,
      progressPct: 50,
    });
    expect(getStreakMilestoneProgress(100)).toEqual({
      achieved: [7, 15, 30, 100],
      nextMilestone: null,
      progressPct: 100,
    });
  });

  it('generates initials cleanly', () => {
    expect(getInitials('Rahul Sharma')).toBe('RS');
    expect(getInitials('Ananya')).toBe('AN');
  });
});
