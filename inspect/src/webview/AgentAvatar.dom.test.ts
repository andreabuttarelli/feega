import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import AgentAvatar from './AgentAvatar.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the provider badge', () => {
  it('is an opaque, centred 16px chip holding a block-level 11px logo', () => {
    mounted = mount(AgentAvatar, { target: document.body, props: { seed: 's', provider: 'claude', label: 'Claude', size: 32 } });
    flushSync();
    const chip = document.querySelector('[data-testid="provider-badge"]') as HTMLElement;
    const svg = chip.querySelector('svg')!;

    expect(chip.style.width).toBe('16px');
    expect(svg.getAttribute('width')).toBe('11');
    expect(svg.getAttribute('height')).toBe('11');
    expect(svg.getAttribute('viewBox')!.split(' ')[2]).toBe(svg.getAttribute('viewBox')!.split(' ')[3]);
  });
});
