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

  it('keeps Share in the top bar, once, and settings in the rail', () => {
    expect(toolbar.match(/<ShareMenu/g)).toHaveLength(1);
    expect(rail).not.toContain('<ShareMenu');
    expect(toolbar).not.toContain('<FeegaMenu');
    expect(toolbar).not.toContain('<EditorModes');
    expect(rail).toContain('<FeegaMenu');
  });

  it('keeps the rail outside the main grid, so the left bar sits beside it', () => {
    expect(app.indexOf('<ModeRail')).toBeLessThan(app.indexOf('<main '));
    expect(app.indexOf('</ModeRail>')).toBeLessThan(app.indexOf('<main '));
  });

  it('uses single device and theme controls', () => {
    expect(app.match(/<DeviceBar /g)).toHaveLength(1);
    expect(app.match(/<SchemeToggle /g)).toHaveLength(1);
  });

  it('mounts the edit destination menu once, beside the branch menu in Changes, and never hides the whole bar', () => {
    expect(app.match(/<EditDestinationMenu/g)).toHaveLength(1);
    expect(toolbar).not.toContain('<EditDestinationMenu');
    expect(app.match(/<div class="changes-branch">.*<BranchMenu.*<EditDestinationMenu/)).not.toBeNull();
    expect(app).not.toMatch(/main\.(no-bar|slim-bar|bare[^{]*)\s\.toolbar\s*\{\s*display:\s*none/);
  });
});
