import { describe, expect, it } from 'vitest';
import { AlertKind, alertOwner, spendAlerts, type AlertPort } from './owner-alert';
import { paidAlertMicrosOf } from './global-cap';

const MICROS = 1_000_000;
const DAY = 86_400_000;
const NOW = 5 * DAY;

function port(to: string | null = 'owner@example.com', sentBefore: AlertKind[] = []) {
  const mails: { to: string; subject: string }[] = [];
  const recorded: AlertKind[] = [];
  const given: AlertPort = {
    to,
    alreadySent: async (kind, sinceMs) => sentBefore.includes(kind) && sinceMs <= NOW,
    record: async (kind) => void recorded.push(kind),
    send: async (mail) => void mails.push(mail)
  };

  return { given, mails, recorded };
}

describe('alertOwner', () => {
  it('mails the owner address and records the kind', async () => {
    const { given, mails, recorded } = port();
    await alertOwner(given, AlertKind.TeamCap, 'A team hit its cap.', NOW);

    expect(mails).toMatchObject([{ to: 'owner@example.com' }]);
    expect(recorded).toEqual([AlertKind.TeamCap]);
  });

  it('sends nothing when no address is set', async () => {
    const { given, mails, recorded } = port(null);
    await alertOwner(given, AlertKind.TeamCap, 'x', NOW);

    expect(mails).toHaveLength(0);
    expect(recorded).toHaveLength(0);
  });

  it('sends at most one mail per kind a day', async () => {
    const { given, mails } = port('owner@example.com', [AlertKind.Unusual]);
    await alertOwner(given, AlertKind.Unusual, 'x', NOW);
    await alertOwner(given, AlertKind.TeamCap, 'x', NOW);

    expect(mails).toHaveLength(1);
  });
});

describe('spendAlerts', () => {
  const caps = { dailyMicros: 10 * MICROS, monthlyMicros: 100 * MICROS };

  it('names the global levels reached and an hour above a quarter of the daily cap', async () => {
    const { given, recorded } = port();
    await spendAlerts(given, { caps, spend: { hourMicros: 3 * MICROS, dayMicros: 8 * MICROS, monthMicros: 8 * MICROS } }, NOW);

    expect(recorded).toEqual([AlertKind.Global50, AlertKind.Global80, AlertKind.Unusual]);
  });

  it('is quiet below every level', async () => {
    const { given, recorded } = port();
    await spendAlerts(given, { caps, spend: { hourMicros: MICROS, dayMicros: MICROS, monthMicros: MICROS } }, NOW);

    expect(recorded).toHaveLength(0);
  });
});

describe('paid spend', () => {
  const caps = { dailyMicros: 10 * MICROS, monthlyMicros: 100 * MICROS };
  const quiet = { hourMicros: 0, dayMicros: 0, monthMicros: 0 };

  it('reads the alert line from the environment, 50 dollars when unset', () => {
    expect(paidAlertMicrosOf({})).toBe(50 * MICROS);
    expect(paidAlertMicrosOf({ SPEND_PAID_DAILY_ALERT_USD: '120' })).toBe(120 * MICROS);
    expect(paidAlertMicrosOf({ SPEND_PAID_DAILY_ALERT_USD: 'x' })).toBe(50 * MICROS);
  });

  it('mails once when what customers paid for in a day reaches the line, and never stops anything', async () => {
    const { given, recorded } = port();
    await spendAlerts(given, { caps, spend: quiet, paid: { dayMicros: 50 * MICROS, alertMicros: 50 * MICROS } }, NOW);

    expect(recorded).toEqual([AlertKind.PaidSpend]);
  });

  it('is quiet below the line', async () => {
    const { given, recorded } = port();
    await spendAlerts(given, { caps, spend: quiet, paid: { dayMicros: 49 * MICROS, alertMicros: 50 * MICROS } }, NOW);

    expect(recorded).toHaveLength(0);
  });
});

