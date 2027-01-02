import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookForChat } from '../../../packages/faces/src';
import { PeerKind } from '../host/ai/transcript';
import PeerMessage from './PeerMessage.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (from: object, onopen = vi.fn()) => {
  mounted = mount(PeerMessage, { target: document.body, props: { from: { slug: 'a', name: 'Read title', provider: 'claude', ...from } as never, peer: PeerKind.Reply, text: 'Done', onopen } });
  flushSync();

  return onopen;
};

describe('a helper reply row', () => {
  it('shows the title, what the helper ran on and the state, in one clickable row', () => {
    const onopen = show({ chat: 'c1', launched: 'Haiku 5.5, low' });

    const row = document.querySelector('[data-testid=ai-peer-toggle]') as HTMLButtonElement;
    row.click();

    expect(row.textContent).toContain('Read title');
    expect(document.querySelector('[data-testid=ai-peer-launched]')?.textContent).toBe('Haiku 5.5, low');
    expect(row.textContent).toContain('replied');
    expect(document.querySelector('[data-testid=ai-peer-run]')).toBeNull();
    expect(onopen).toHaveBeenCalledWith('c1');
  });
});

describe('a message from a chat of the group', () => {
  it('wears the face of that chat, and no agent badge', () => {
    show({ face: { shape: 'circle', color: '#ff5a1f', face: 'classic' } });

    expect(document.querySelector('.mark')?.getAttribute('data-color')).toBe('#ff5a1f');
    expect(document.querySelector('[data-testid=agent-avatar]')).toBeNull();
  });

  it('gives an old message without a face the face of its chat', () => {
    show({ chat: 'c1' });

    expect(document.querySelector('.mark')?.getAttribute('data-color')).toBe(lookForChat('c1').color);
  });
});
