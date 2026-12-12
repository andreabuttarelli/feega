import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ShareMenu from './ShareMenu.svelte';
import { ShareItem, ShareLook } from './share-menu';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = (items: ShareItem[]) => {
  const onpick = vi.fn();
  mounted = mount(ShareMenu, { target: document.body, props: { items, onpick } });
  flushSync();

  return onpick;
};

const trigger = () => document.querySelector('[data-testid="share-button"]') as HTMLButtonElement | null;
const rows = () => [...document.querySelectorAll('[role="menuitem"]')] as HTMLElement[];
const open = async () => {
  trigger()!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
  await vi.waitFor(() => expect(rows().length).toBeGreaterThan(0));
};

describe('Share menu in the top bar', () => {
  it('is the only share control', () => {
    shown([ShareItem.Share, ShareItem.Invite, ShareItem.Handoff]);

    expect(document.querySelectorAll('button')).toHaveLength(1);
    expect(trigger()?.textContent).toContain('Share');
  });

  it('shows an icon without the word when asked for the icon look', () => {
    mounted = mount(ShareMenu, { target: document.body, props: { items: [ShareItem.Share], onpick: vi.fn(), look: ShareLook.Icon } });
    flushSync();

    expect(trigger()?.textContent?.trim()).toBe('');
    expect(trigger()?.querySelector('svg')).not.toBeNull();
    expect(trigger()?.getAttribute('aria-label')).toBe('Share project');
  });

  it('lists share, invite and handoff', async () => {
    shown([ShareItem.Share, ShareItem.Invite, ShareItem.Handoff]);
    await open();

    expect(rows().map((row) => row.textContent?.trim())).toEqual(['Share project', 'Invite people', 'Hand off to client']);
  });

  it('lists only what the account can do', async () => {
    shown([ShareItem.Handoff]);
    await open();

    expect(rows().map((row) => row.textContent?.trim())).toEqual(['Hand off to client']);
  });

  it.each([
    ['Share project', ShareItem.Share],
    ['Invite people', ShareItem.Invite],
    ['Handoff', ShareItem.Handoff]
  ])('reports %s', async (label, item) => {
    const onpick = shown([ShareItem.Share, ShareItem.Invite, ShareItem.Handoff]);
    await open();

    rows().find((row) => row.textContent?.trim() === label)!.click();

    await vi.waitFor(() => expect(onpick).toHaveBeenCalledWith(item));
  });

  it('is hidden when there is nothing to do', () => {
    shown([]);

    expect(trigger()).toBeNull();
  });
});
