import { describe, expect, it } from 'vitest';
import { Screen } from '../webview/swarm-scenario';
import { Device, type BuyerPersona } from './persona';
import { briefOf, moodOf, screenOf, specOf } from './mapping';

const base: BuyerPersona = { slug: 'mia', name: 'Mia', role: 'Head of design', companyType: 'Agency', goals: 'Find the price', frustrations: 'Hidden fees', techSavvy: 3, device: Device.Desktop, patience: 3, priceSensitivity: 3, wouldPay: '20 euro a month', notes: '' };

describe('persona to swarm mapping', () => {
  it('starts a patient persona with more patience than an impatient one', () => {
    expect(moodOf({ ...base, patience: 5 }).patience).toBeGreaterThan(moodOf({ ...base, patience: 1 }).patience);
  });

  it('starts a low tech persona more confused', () => {
    expect(moodOf({ ...base, techSavvy: 1 }).confusion).toBeGreaterThan(moodOf({ ...base, techSavvy: 5 }).confusion);
  });

  it('keeps every meter between 0 and 100', () => {
    for (const patience of [1, 5] as const) {
      for (const techSavvy of [1, 5] as const) {
        Object.values(moodOf({ ...base, patience, techSavvy })).forEach((value) => expect(value >= 0 && value <= 100).toBe(true));
      }
    }
  });

  it('says how the price should feel from price sensitivity and what they would pay', () => {
    expect(briefOf({ ...base, priceSensitivity: 5 })).toMatch(/expensive/i);
    expect(briefOf({ ...base, priceSensitivity: 1 })).toMatch(/cheap|fair/i);
    expect(briefOf(base)).toContain('20 euro a month');
  });

  it('puts role, company and frustrations in the brief', () => {
    const brief = briefOf(base);

    expect(brief).toContain('Head of design');
    expect(brief).toContain('Agency');
    expect(brief).toContain('Hidden fees');
  });

  it('sends a tablet to the desktop card and a phone to the phone card', () => {
    expect(screenOf(Device.Phone)).toBe(Screen.Phone);
    expect(screenOf(Device.Tablet)).toBe(Screen.Desktop);
    expect(screenOf(Device.Desktop)).toBe(Screen.Desktop);
  });

  it('builds the swarm spec of a persona', () => {
    expect(specOf(base)).toMatchObject({ name: 'Mia', goal: 'Find the price', device: Screen.Desktop, mood: moodOf(base), brief: briefOf(base) });
  });

  it('falls back to the role when there is no goal', () => {
    expect(specOf({ ...base, goals: '' }).goal).toMatch(/Head of design/);
  });
});
