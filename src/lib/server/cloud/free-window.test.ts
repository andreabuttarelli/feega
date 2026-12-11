import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { DEFAULT_FREE_CLOUD_UNTIL, FREE_CLOUD_WARNING_DAYS, freeCloudUntil, freeWindowDaysLeft, freeWindowOpen } from './free-window';

const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`);

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
});

afterEach(() => vi.restoreAllMocks());

describe('the end of the free Cloud period', () => {
  it('is the date in FREE_CLOUD_UNTIL', () => {
    mocks.env.FREE_CLOUD_UNTIL = '2027-03-01';

    expect(freeCloudUntil()).toBe('2027-03-01');
  });

  it('defaults to 2027-02-11 when the variable is missing', () => {
    expect(DEFAULT_FREE_CLOUD_UNTIL).toBe('2027-02-11');
    expect(freeCloudUntil()).toBe('2027-02-11');
  });

  it('defaults and logs a warning when the date is invalid', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.env.FREE_CLOUD_UNTIL = 'next spring';

    expect(freeCloudUntil()).toBe('2027-02-11');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('is switched off by an empty value', () => {
    mocks.env.FREE_CLOUD_UNTIL = '';

    expect(freeCloudUntil()).toBeNull();
    expect(freeWindowOpen(day('2026-12-11'))).toBe(false);
  });
});

describe('the free Cloud period', () => {
  it('is open before the end date and closed from it, with no deploy', () => {
    expect(freeWindowOpen(day('2026-12-11'))).toBe(true);
    expect(freeWindowOpen(day('2027-02-10'))).toBe(true);
    expect(freeWindowOpen(day('2027-02-11'))).toBe(false);
    expect(freeWindowOpen(day('2027-06-01'))).toBe(false);
  });

  it('follows a date moved in the environment', () => {
    mocks.env.FREE_CLOUD_UNTIL = '2027-06-01';

    expect(freeWindowOpen(day('2027-03-01'))).toBe(true);
  });

  it('is closed when the date is already past', () => {
    mocks.env.FREE_CLOUD_UNTIL = '2026-01-01';

    expect(freeWindowOpen(day('2026-12-11'))).toBe(false);
  });

  it('counts the days left only in the last warning days', () => {
    expect(freeWindowDaysLeft(day('2026-12-11'))).toBeNull();
    expect(freeWindowDaysLeft(day('2027-01-27'))).toBeNull();
    expect(FREE_CLOUD_WARNING_DAYS).toBe(14);
    expect(freeWindowDaysLeft(day('2027-01-28'))).toBe(14);
    expect(freeWindowDaysLeft(day('2027-02-10'))).toBe(1);
  });

  it('has no days left once it is over or switched off', () => {
    expect(freeWindowDaysLeft(day('2027-02-11'))).toBeNull();
    mocks.env.FREE_CLOUD_UNTIL = '';
    expect(freeWindowDaysLeft(day('2027-02-10'))).toBeNull();
  });
});
