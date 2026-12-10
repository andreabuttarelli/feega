import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ForcedStateFrame from './ForcedStateFrame.svelte';
import { PageStateChoice } from './page-states';

let mounted: ReturnType<typeof mount> | null = null;

function render(active: PageStateChoice) {
  const onreset = vi.fn();
  mounted = mount(ForcedStateFrame, { target: document.body, props: { active, onreset } });
  flushSync();

  return onreset;
}

const frame = () => document.querySelector<HTMLElement>('[data-testid=forced-state-frame]');
const reset = () => document.querySelector<HTMLButtonElement>('[data-testid=forced-state-reset]')!;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the forced state frame', () => {
  it('is not drawn on Default', () => {
    render(PageStateChoice.Default);

    expect(frame()).toBeNull();
  });

  it('names the forced state', () => {
    render(PageStateChoice.Loading);

    expect(frame()?.textContent).toContain('Showing: Loading');
  });

  it('goes back to Default when the cross is clicked', () => {
    const onreset = render(PageStateChoice.Loading);

    reset().click();

    expect(onreset).toHaveBeenCalledOnce();
  });
});
