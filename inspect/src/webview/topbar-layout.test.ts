import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('./App.svelte', import.meta.url), 'utf8');

const address = app.match(/<form class="address"[\s\S]*?<\/form>/)?.[0] ?? '';
const right = app.match(/<div class="tb-right">[\s\S]*?<\/div>/)?.[0] ?? '';

describe('top bar layout', () => {
  it('puts the checks badge in the address bar, after the server dot', () => {
    expect(address.indexOf('<ChecksMenu')).toBeGreaterThan(address.indexOf('<ServerPopover'));
    expect(right).not.toContain('<ChecksMenu');
  });

  it('keeps one Share menu on the right, with no standalone handoff or invite control', () => {
    expect(right).toContain('<ShareMenu');
    expect(right).not.toContain('oninvite={canShare');
    expect(app).not.toContain('handoff-trigger');
  });

  it('uses single device and theme controls', () => {
    expect(app.match(/<DeviceBar /g)).toHaveLength(1);
    expect(app.match(/<SchemeToggle /g)).toHaveLength(1);
  });
});
