import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MARK } from '../messages';
import { PickLook } from './in-page';
import { liveProps } from './live-props.svelte';
import PickBox from './PickBox.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = () => {
  const post = vi.fn();
  const page = { post, epoch: 1, framed: false };
  const props = liveProps({ look: PickLook.Picked, box: { x: 40, y: 90, width: 100, height: 20 }, page: page as typeof page | null, id: 'pick:1', at: { source: 'a.svelte:1:1', index: 0 }, testid: 'pick' });
  mounted = mount(PickBox as never, { target: document.body, props });
  flushSync();

  return { props, post, page, box: () => document.querySelector('[data-testid=pick]')! };
};

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('a box the page draws', () => {
  it('goes to the page as a picture of itself and hides in the editor', () => {
    const { post, box } = shown();

    const [sent] = post.mock.calls[0];
    expect(sent).toMatchObject({ type: MARK, id: 'pick:1', at: { source: 'a.svelte:1:1', index: 0 } });
    expect(sent.picture.nodes[0].attributes).toMatchObject({ style: 'inset:0' });
    expect(sent.picture.css).toContain('outline');
    expect(box().hasAttribute('data-in-page')).toBe(true);
  });

  it('sends nothing when only its place in the editor changes', async () => {
    const { props, post } = shown();

    props.box = { x: 40, y: 300, width: 100, height: 20 };
    flushSync();
    await settled();

    expect(post).toHaveBeenCalledOnce();
  });

  it('is sent again to a page that started over', () => {
    const { props, post, page } = shown();

    props.page = { ...page, epoch: 2 };
    flushSync();

    expect(post).toHaveBeenCalledTimes(2);
  });

  it('leaves the page and comes back to the editor when the page stops drawing', () => {
    const { props, post, box } = shown();

    props.page = null;
    flushSync();

    expect(post).toHaveBeenLastCalledWith({ type: MARK, id: 'pick:1', picture: null });
    expect(box().hasAttribute('data-in-page')).toBe(false);
  });
});
