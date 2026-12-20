import { describe, expect, it } from 'vitest';
import { DeviceMode } from './flow-devices.svelte';
import { PLACEHOLDER_FLOWS, placeholdersFor } from './placeholder-flows';

describe('placeholdersFor', () => {
  it('gives every example flow when nothing was analyzed', () => {
    expect(placeholdersFor(0, false, DeviceMode.Desktop).map((l) => l.flow.name)).toEqual(['Sign up', 'Checkout', 'Onboarding', 'Settings', 'Search']);
  });

  it('gives 4 to 5 flows of at least 3 steps', () => {
    expect(PLACEHOLDER_FLOWS.length).toBeGreaterThanOrEqual(4);
    expect(PLACEHOLDER_FLOWS.every((f) => f.steps.length >= 3)).toBe(true);
  });

  it('draws no picture for any step', () => {
    const all = placeholdersFor(0, false, DeviceMode.Desktop);

    expect(all.every((l) => l.flow.steps.every((s) => s.image === ''))).toBe(true);
    expect(all.every((l) => Object.keys(l.images).length === 0)).toBe(true);
  });

  it('gives each placeholder its own slug', () => {
    const slugs = placeholdersFor(0, false, DeviceMode.Desktop).map((l) => l.flow.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('is gone when flows exist and the agent is idle', () => {
    expect(placeholdersFor(1, false, DeviceMode.Desktop)).toEqual([]);
  });

  it('gives way one by one while the agent is analyzing', () => {
    expect(placeholdersFor(2, true, DeviceMode.Desktop).map((l) => l.flow.name)).toEqual(['Onboarding', 'Settings', 'Search']);
    expect(placeholdersFor(5, true, DeviceMode.Desktop)).toEqual([]);
    expect(placeholdersFor(9, true, DeviceMode.Desktop)).toEqual([]);
  });

  it('takes the viewport of the device', () => {
    expect(placeholdersFor(0, false, DeviceMode.Phone)[0].flow.viewport.w).toBeLessThanOrEqual(600);
  });
});
