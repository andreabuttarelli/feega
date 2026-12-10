import { describe, expect, it } from 'vitest';
import { parseRange } from './stats-range';

const NOW = new Date('2026-12-05T10:00:00Z');

const parse = (query: string) => parseRange(new URLSearchParams(query), NOW);

describe('parseRange', () => {
  it('defaults to the last 30 days, today included', () => {
    expect(parse('')).toEqual({ preset: '30d', from: '2026-11-06', to: '2026-12-05' });
  });

  it('reads the 7d and 90d presets', () => {
    expect(parse('range=7d')).toEqual({ preset: '7d', from: '2026-11-29', to: '2026-12-05' });
    expect(parse('range=90d')).toEqual({ preset: '90d', from: '2026-09-07', to: '2026-12-05' });
  });

  it('falls back to the default on an unknown preset', () => {
    expect(parse('range=forever').preset).toBe('30d');
  });

  it('reads a custom range', () => {
    expect(parse('range=custom&from=2026-10-01&to=2026-10-31')).toEqual({ preset: 'custom', from: '2026-10-01', to: '2026-10-31' });
  });

  it('swaps a reversed custom range and clamps the end to today', () => {
    expect(parse('range=custom&from=2026-10-31&to=2026-10-01')).toEqual({ preset: 'custom', from: '2026-10-01', to: '2026-10-31' });
    expect(parse('range=custom&from=2026-12-01&to=2027-01-10').to).toBe('2026-12-05');
  });

  it('falls back to the default on a malformed custom range', () => {
    expect(parse('range=custom&from=yesterday&to=2026-10-31').preset).toBe('30d');
    expect(parse('range=custom&from=2026-02-31&to=2026-03-01').preset).toBe('30d');
    expect(parse('range=custom').preset).toBe('30d');
  });

  it('caps a custom range at one year', () => {
    expect(parse('range=custom&from=2020-01-01&to=2026-12-05').from).toBe('2025-12-06');
  });
});
