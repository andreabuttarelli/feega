import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StarPrompt from './StarPrompt.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = () => {
  const onstar = vi.fn();
  const ondismiss = vi.fn();
  mounted = mount(StarPrompt, { target: document.body, props: { onstar, ondismiss } });
  flushSync();

  return { onstar, ondismiss };
};

describe('star prompt', () => {
  it('asks for a star in plain words', () => {
    show();

    expect(document.querySelector('[data-testid="star-prompt"]')?.textContent).toContain('Feega is free and open source');
  });

  it('the button reports the click', () => {
    const { onstar, ondismiss } = show();
    (document.querySelector('[data-testid="star-prompt-star"]') as HTMLButtonElement).click();

    expect(onstar).toHaveBeenCalledOnce();
    expect(ondismiss).not.toHaveBeenCalled();
  });

  it('the X dismisses it', () => {
    const { onstar, ondismiss } = show();
    (document.querySelector('[data-testid="star-prompt-dismiss"]') as HTMLButtonElement).click();

    expect(ondismiss).toHaveBeenCalledOnce();
    expect(onstar).not.toHaveBeenCalled();
  });
});
