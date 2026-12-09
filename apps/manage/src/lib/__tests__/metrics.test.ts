import { describe, expect, it } from 'vitest';
import { METRIC_DAYS, metricBarHeight, metricWindow, numberValue, percentage, standardMetricDays } from '../metrics';

describe('operator metric presentation', () => {
  it('omits missing bars without hiding observed zeros', () => {
    expect(metricBarHeight(null, 8, 140)).toBeNull();
    expect(metricBarHeight(undefined, 8, 140)).toBeNull();
    expect(metricBarHeight(0, 8, 140)).toBe(1);
  });

  it('scales positive bars against the shared axis maximum', () => {
    expect(metricBarHeight(4, 8, 140)).toBe(70);
    expect(metricBarHeight(8, 8, 140)).toBe(140);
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
