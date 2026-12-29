import { describe, expect, it } from 'vitest';
import {
  formatHours,
  formatHoursToHrMin,
  formatMinutesToHrMin,
  getMonthRangeIst,
  getTodayIst,
  getWeekRangeIst,
  getYearRangeIst,
  shiftIstDate,
  toIstDateString,
} from '../dateIst';

describe('dateIst (Asia/Kolkata timezone utilities)', () => {
  it('converts UTC timestamp near midnight accurately to Asia/Kolkata date', () => {
    // 2026-12-13T18:40:00Z is 2026-12-14 00:10 IST
    const utcLateEvening = new Date('2026-12-13T18:40:00Z');
    expect(toIstDateString(utcLateEvening)).toBe('2026-12-14');

    // 2026-12-13T18:20:00Z is 2026-12-13 23:50 IST
    const utcBeforeMidnightIst = new Date('2026-12-13T18:20:00Z');
    expect(toIstDateString(utcBeforeMidnightIst)).toBe('2026-12-13');
  });

  it('resets getTodayIst at 3:00 AM IST rather than midnight', () => {
    // 2026-12-15 00:05 IST = 2026-12-14T18:35:00Z -> still Dec 14 study day
    expect(getTodayIst(new Date('2026-12-14T18:35:00Z'))).toBe('2026-12-14');
    // 2026-12-15 02:30 IST = 2026-12-14T21:00:00Z -> still Dec 14 study day
    expect(getTodayIst(new Date('2026-12-14T21:00:00Z'))).toBe('2026-12-14');
    // 2026-12-15 02:59 IST = 2026-12-14T21:29:00Z -> still Dec 14 study day
    expect(getTodayIst(new Date('2026-12-14T21:29:00Z'))).toBe('2026-12-14');
    // 2026-12-15 03:00 IST = 2026-12-14T21:30:00Z -> flips to Dec 15 study day
    expect(getTodayIst(new Date('2026-12-14T21:30:00Z'))).toBe('2026-12-15');
  });

  it('computes Monday-Sunday week ranges correctly', () => {
    // 2026-12-13 is a Sunday -> week should be Mon Dec 7 to Sun Dec 13
    expect(getWeekRangeIst('2026-12-13')).toEqual({
      start: '2026-12-07',
      end: '2026-12-13',
    });

    // 2026-12-14 is a Monday -> week should be Mon Dec 14 to Sun Dec 20
    expect(getWeekRangeIst('2026-12-14')).toEqual({
      start: '2026-12-14',
      end: '2026-12-20',
    });
  });

  it('computes month and year ranges accurately including leap years', () => {
    expect(getMonthRangeIst('2024-02-15')).toEqual({
      start: '2024-02-01',
      end: '2024-02-29',
    });
    expect(getYearRangeIst('2026-07-04')).toEqual({
      start: '2026-01-01',
      end: '2026-12-31',
    });
  });

  it('shifts dates and formats hours/minutes cleanly', () => {
    expect(shiftIstDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(formatHours(8.5)).toBe('8.5');
    expect(formatHours(8.0)).toBe('8');
    expect(formatMinutesToHrMin(150)).toBe('2h 30m');
    expect(formatMinutesToHrMin(45)).toBe('45m');
    expect(formatHoursToHrMin(7.08)).toBe('7h 5m');
    expect(formatHoursToHrMin(7.25)).toBe('7h 15m');
    expect(formatHoursToHrMin(5.67)).toBe('5h 40m');
    expect(formatHoursToHrMin(8.5)).toBe('8h 30m');
    expect(formatHoursToHrMin(6)).toBe('6h');
    expect(formatHoursToHrMin(0)).toBe('0h');
  });
});
