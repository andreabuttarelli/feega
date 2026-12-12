import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('./App.svelte', import.meta.url), 'utf8');

const address = app.match(/<form class="address"[\s\S]*?<\/form>/)?.[0] ?? '';
const toolbar = app.match(/<header class="toolbar"[\s\S]*?<\/header>/)?.[0] ?? '';
const rail = app.match(/<ModeRail[\s\S]*?<\/ModeRail>/)?.[0] ?? '';

describe('top bar layout', () => {
  it('puts the checks badge in the address bar, after the server dot', () => {
    expect(address.indexOf('<ChecksMenu')).toBeGreaterThan(address.indexOf('<ServerPopover'));
    expect(toolbar.match(/<ChecksMenu/g)).toHaveLength(1);
  });

  it('moves the mode switch, settings and Share out of the top bar into the rail', () => {
    expect(toolbar).not.toContain('<ShareMenu');
    expect(toolbar).not.toContain('<FeegaMenu');
    expect(toolbar).not.toContain('<EditorModes');
    expect(rail).toContain('<ShareMenu');
    expect(rail).toContain('<FeegaMenu');
    expect(app).not.toContain('handoff-trigger');
  });

  it('keeps the rail outside the main grid, so the left bar sits beside it', () => {
    expect(app.indexOf('<ModeRail')).toBeLessThan(app.indexOf('<main '));
    expect(app.indexOf('</ModeRail>')).toBeLessThan(app.indexOf('<main '));
  });

  it('uses single device and theme controls', () => {
    expect(app.match(/<DeviceBar /g)).toHaveLength(1);
    expect(app.match(/<SchemeToggle /g)).toHaveLength(1);
  });
});
