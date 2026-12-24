import { describe, expect, it } from 'vitest';
import { Limit, Surface, balanceOf, screenOf, type LimitPayload } from './index';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 24, 12, 0);
const ZONE = 'UTC';

const OFFER = { hoursPerDay: 18, machines: 3, priceEur: 50, credits: 5000, creditHours: 250, storeProduct: 'app.feega.mobile.credits.m.monthly' };

const day: LimitPayload = {
  limit: Limit.Day,
  usedMs: 4 * HOUR,
  allowedMs: 4 * HOUR,
  machines: null,
  freesAtMs: Date.UTC(2026, 11, 24, 19, 20),
  top: [{ name: 'leads', ms: 2 * HOUR }, { name: 'bakery', ms: 70 * 60_000 }],
  offer: OFFER,
  viewer: { canBuy: true, askNames: [] }
};

const view = (payload: LimitPayload, surface = Surface.Web) => screenOf({ payload, surface, nowMs: NOW, zone: ZONE });

describe('the limit screen', () => {
  it('says what was used, when it frees up and what the next plan gives', () => {
    const screen = view(day);

    expect(screen.bar).toEqual({ fraction: 1, label: '4 h of 4 h today' });
    expect(screen.frees).toBe('Opens again at 19:20');
    expect(screen.rows).toEqual([{ name: 'leads', time: '2 h', fraction: 1 }, { name: 'bakery', time: '1 h 10 min', fraction: 70 / 120 }]);
    expect(screen.offer).toEqual({ label: 'Raise to 18 hours a day', price: '50 € a month, VAT excluded', gives: '3 machines at once', storeProduct: OFFER.storeProduct });
  });

  it('sells nothing when no plan lifts the limit, and points to support', () => {
    const screen = view({ ...day, offer: null });

    expect(screen.offer).toBeNull();
    expect(screen.support).toBe('Need more? Write to support@feega.app');
  });

  it('shows who can change the plan to a person who cannot', () => {
    const screen = view({ ...day, viewer: { canBuy: false, askNames: ['Anna', 'Luca'] } });

    expect(screen.offer).toBeNull();
    expect(screen.ask).toBe('Only Anna and Luca can change the plan. Ask them.');
  });

  it('never mentions the web in the app and sends the button to the store plans', () => {
    const screen = view(day, Surface.App);

    expect(screen.offer).toMatchObject({ label: 'Raise to 18 hours a day', price: null, gives: '3 machines at once' });
    expect(screen.computer).toBeNull();
    expect(JSON.stringify({ ...screen, computer: undefined })).not.toMatch(/web|website|browser|computer|VAT/i);
  });

  it('lists the machines on, each with a stop', () => {
    const screen = view({ ...day, limit: Limit.Machines, usedMs: null, allowedMs: null, machines: { allowed: 1, running: [{ projectId: 'p1', name: 'leads' }] } });

    expect(screen.title).toBe('Too many machines on');
    expect(screen.running).toEqual([{ projectId: 'p1', name: 'leads' }]);
    expect(screen.bar).toBeNull();
  });

  it('tells a spent team that nothing it can buy lifts the money limit', () => {
    const screen = view({ ...day, limit: Limit.Money, usedMs: null, allowedMs: null, freesAtMs: null, offer: null });

    expect(screen.title).toBe('Your team reached its limit');
    expect(screen.offer).toBeNull();
    expect(screen.frees).toBeNull();
  });

  it('offers credits when they ran out', () => {
    const screen = view({ ...day, limit: Limit.Credits, usedMs: null, allowedMs: null, freesAtMs: null, offer: OFFER });

    expect(screen.title).toBe('Your credits are used up');
    expect(screen.offer).toMatchObject({ label: 'Add credits', gives: '5000 credits, about 250 hours' });
    expect(screen.rowsTitle).toBe('What used them');
  });

  it('shows three projects, then how many more', () => {
    const top = ['a', 'b', 'c', 'd', 'e'].map((name, at) => ({ name, ms: (5 - at) * HOUR }));
    const screen = view({ ...day, top });

    expect(screen.rows.map((row) => row.name)).toEqual(['a', 'b', 'c']);
    expect(screen.more).toBe('and 2 more');
  });

  it('offers the computer on the web, saying what it does, and nothing on a phone app', () => {
    expect(view(day).computer).toEqual({ label: 'Work on your computer', note: 'No daily hours there. Run npx feega or use the desktop app.' });
  });

  it('says tomorrow when it frees up on another day', () => {
    expect(view({ ...day, freesAtMs: Date.UTC(2026, 11, 25, 3, 10) }).frees).toBe('Opens again tomorrow at 03:10');
  });
});

describe('balanced lines', () => {
  it.each([
    ["You used today's hours", 19, "You used\ntoday's hours"],
    ['Too many machines on', 19, 'Too many\nmachines on'],
    ['Your credits are used up', 19, 'Your credits\nare used up'],
    ['Your machines can run 4 h in a day. You used it all.', 40, 'Your machines can run 4 h\nin a day. You used it all.'],
    ['Short', 19, 'Short']
  ])('%s', (text, max, expected) => {
    expect(balanceOf(text, max)).toBe(expected);
  });
});
