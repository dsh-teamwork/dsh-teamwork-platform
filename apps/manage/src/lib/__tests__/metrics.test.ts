import { describe, expect, it } from 'vitest';
import { METRIC_DAYS, metricWindow, numberValue, percentage, standardMetricDays, trendGeometry } from '../metrics';

describe('operator metric presentation', () => {
  it('keeps missing history as gaps rather than zero', () => {
    const geometry = trendGeometry([
      { date: '2026-11-26', value: 4 },
      { date: '2026-11-27', value: null },
      { date: '2026-11-28', value: 0 },
      { date: '2026-11-29', value: 8 },
    ], 8);
    expect(geometry.paths).toHaveLength(2);
    expect(geometry.paths[0]).toBe('M12.00 82.00');
    expect(geometry.paths[1]).toBe('M476.00 152.00 L708.00 12.00');
    expect(geometry.dots.map(dot => dot.date)).toEqual(['2026-11-26', '2026-11-28', '2026-11-29']);
  });

  it('handles one day, zero and entirely uncollected ranges', () => {
    const one = trendGeometry([{ date: '2026-11-29', value: 0 }], 0);
    expect(one.paths).toEqual(['M360.00 152.00']);
    expect(one.dots).toHaveLength(1);
    expect(trendGeometry([{ date: '2026-11-29', value: null }], 0).paths).toEqual([]);
    expect(trendGeometry([], 0).dots).toEqual([]);
  });

  it('computes only inclusive standard UTC ranges across month boundaries', () => {
    expect(METRIC_DAYS).toEqual([7, 14, 30, 60]);
    const today = new Date('2026-11-30T23:30:00Z');
    expect(metricWindow(7, today)).toEqual({ from: '2026-11-24', to: '2026-11-30' });
    expect(metricWindow(14, today)).toEqual({ from: '2026-11-17', to: '2026-11-30' });
    expect(metricWindow(30, today)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(metricWindow(60, today)).toEqual({ from: '2026-10-02', to: '2026-11-30' });
    expect(standardMetricDays('2026-11-01', '2026-11-30')).toBe(30);
    expect(standardMetricDays('2026-11-24', '2026-11-30')).toBe(7);
    expect(standardMetricDays('2026-10-15', '2026-11-30')).toBe(30);
    expect(standardMetricDays('bad', '2026-11-30')).toBe(30);
    expect(standardMetricDays()).toBe(30);
  });

  it('formats missing and fractional operator measures without inventing data', () => {
    expect(numberValue(null)).toBe('—');
    expect(percentage(1, 4)).toBe('25.0%');
    expect(percentage(0, 0)).toBe('—');
  });
});
