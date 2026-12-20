import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PersonaAvatar from './PersonaAvatar.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const frame = () => new Promise((done) => requestAnimationFrame(() => done(null)));

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('the avatar reaction', () => {
  it('pops when the pointer enters it', async () => {
    mounted = mount(PersonaAvatar, { target: document.body, props: { seed: 'a', label: 'a' } });
    flushSync();

    document.querySelector('svg')!.dispatchEvent(new Event('pointerenter'));
    await frame();
    flushSync();

    expect(document.querySelector('.face')!.classList.contains('pop')).toBe(true);
  });

  it('pops when the key it was given changes, not on first draw', async () => {
    const props = $state({ seed: 'a', label: 'a', react: 'Working…' });
    mounted = mount(PersonaAvatar, { target: document.body, props });
    flushSync();
    await frame();
    expect(document.querySelector('.face')!.classList.contains('pop')).toBe(false);

    props.react = 'Stopped';
    flushSync();
    await frame();
    flushSync();

    expect(document.querySelector('.face')!.classList.contains('pop')).toBe(true);
  });

  it('stays still under reduced motion', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    mounted = mount(PersonaAvatar, { target: document.body, props: { seed: 'a', label: 'a' } });
    flushSync();

    document.querySelector('svg')!.dispatchEvent(new Event('pointerenter'));
    await frame();
    flushSync();

    expect(document.querySelector('.face')!.classList.contains('pop')).toBe(false);
  });
});
