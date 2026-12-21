import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FileKind } from '../file-kind';
import { FileShow } from '../messages';
import Artifacts from './Artifacts.svelte';
import { artifactHeard } from './file-refs.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const PNG = 'iVBORw0KGgo=';
const text = (value: string) => btoa(value);

const open = (refs: { path: string; kind: FileKind }[]) => {
  const onshow = vi.fn<(path: string, how: FileShow) => void>();
  mounted = mount(Artifacts, { target: document.body, props: { refs, onshow } });
  flushSync();

  return onshow;
};

const press = (key: string) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key }));
  flushSync();
};

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('inline artifacts in the chat', () => {
  it('shows several images as a grid of thumbnails', () => {
    ['/o/a.png', '/o/b.png', '/o/c.png'].forEach((path) => artifactHeard(path, { mimeType: 'image/png', data: PNG }));
    open(['/o/a.png', '/o/b.png', '/o/c.png'].map((path) => ({ path, kind: FileKind.Image })));

    expect(document.querySelectorAll('[data-testid=chat-thumb]')).toHaveLength(3);
  });

  it('opens a thumbnail in the lightbox, steps through the images and closes on Escape', () => {
    ['/o/a.png', '/o/b.png'].forEach((path) => artifactHeard(path, { mimeType: 'image/png', data: PNG }));
    open(['/o/a.png', '/o/b.png'].map((path) => ({ path, kind: FileKind.Image })));

    document.querySelector<HTMLElement>('[data-testid=chat-thumb]')!.click();
    flushSync();
    const count = () => document.querySelector('[data-testid=chat-viewer-count]')?.textContent;
    expect(count()).toBe('1 / 2');

    document.querySelector<HTMLElement>('[data-testid=chat-viewer-next]')!.click();
    flushSync();
    expect(count()).toBe('2 / 2');

    press('ArrowRight');
    expect(count()).toBe('1 / 2');

    press('Escape');
    expect(document.querySelector('[data-testid=chat-viewer]')).toBeNull();
  });

  it('reveals or opens the file from the lightbox', () => {
    artifactHeard('/o/a.png', { mimeType: 'image/png', data: PNG });
    const onshow = open([{ path: '/o/a.png', kind: FileKind.Image }]);

    document.querySelector<HTMLElement>('[data-testid=chat-thumb]')!.click();
    flushSync();
    document.querySelector<HTMLElement>('[data-testid=chat-viewer-reveal]')!.click();
    document.querySelector<HTMLElement>('[data-testid=chat-viewer-open]')!.click();

    expect(onshow.mock.calls).toEqual([['/o/a.png', FileShow.Reveal], ['/o/a.png', FileShow.Open]]);
  });

  it('draws an html file as a sandboxed frame with no script and no same-origin access', () => {
    artifactHeard('/o/p.html', { mimeType: 'text/html', data: text('<h1>Hi</h1>') });
    open([{ path: '/o/p.html', kind: FileKind.Html }]);

    const frame = document.querySelector('iframe')!;
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toBe('<h1>Hi</h1>');
  });

  it('draws a markdown file as a card with its title, and reads it in an overlay', () => {
    artifactHeard('/o/n.md', { mimeType: 'text/markdown', data: text('# Plan\n\nfirst line\nsecond line') });
    open([{ path: '/o/n.md', kind: FileKind.Markdown }]);

    const card = document.querySelector('[data-kind=markdown]')!;
    expect(card.textContent).toContain('Plan');
    expect(card.textContent).toContain('first line');

    document.querySelector<HTMLElement>('[data-testid=chat-artifact-open]')!.click();
    flushSync();
    expect(document.querySelector('[data-testid=chat-reader] h3')?.textContent).toBe('Plan');
  });

  it('draws a video with a player', () => {
    artifactHeard('/o/c.mp4', { mimeType: 'video/mp4', data: 'AAAA' });
    open([{ path: '/o/c.mp4', kind: FileKind.Video }]);

    expect(document.querySelector('video')?.getAttribute('src')).toMatch(/^data:video\/mp4;base64,/);
  });

  it('offers the boards on an image and lists New board', () => {
    artifactHeard('/o/a.png', { mimeType: 'image/png', data: PNG });
    open([{ path: '/o/a.png', kind: FileKind.Image }]);

    document.querySelector<HTMLButtonElement>('[data-testid=artifact-board]')!.click();
    flushSync();

    expect(document.querySelector('[data-testid=artifact-board-menu]')?.textContent).toContain('New board');
  });

  it('keeps Add to board disabled for a video', () => {
    artifactHeard('/o/c.mp4', { mimeType: 'video/mp4', data: 'AAAA' });
    open([{ path: '/o/c.mp4', kind: FileKind.Video }]);

    expect(document.querySelector<HTMLButtonElement>('[data-testid=artifact-board]')?.disabled).toBe(true);
  });

  it('shows nothing for a file the host refused', () => {
    artifactHeard('/o/bad.png', null);
    open([{ path: '/o/bad.png', kind: FileKind.Image }]);

    expect(document.querySelector('[data-testid=chat-thumbs]')).toBeNull();
  });
});
