import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import WelcomeCard from './WelcomeCard.svelte';
import { FRESH } from '../welcome/welcome';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the welcome buttons', () => {
  it('are the same calls to action as the rest of the app', () => {
    const nothing = () => undefined;
    mounted = mount(WelcomeCard, { target: document.body, props: { welcome: { ...FRESH, scanned: true }, name: 'Giulia', facts: null, agent: null, signedIn: false, working: false, onstart: nothing, onlater: nothing, onfinish: nothing, onclose: nothing, ontry: nothing, asks: [], onask: nothing, onconnect: nothing, onagent: nothing, onsignin: nothing, onfigma: nothing, arrived: null } as never });
    flushSync();

    const look = (id: string) => document.querySelector(`[data-testid="${id}"]`)!.getAttribute('data-look');
    expect([look('welcome-skip'), look('welcome-next')]).toEqual(['quiet', 'main']);
  });
});
