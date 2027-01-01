// @vitest-environment jsdom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import TopBarPill from './TopBarPill.svelte';

const menu = createRawSnippet(() => ({ render: () => '<button type="button">open a folder</button>' }));

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (shell: boolean, atHome: boolean) => {
  mounted = mount(TopBarPill, {
    target: document.body,
    props: { shell, atHome, project: atHome ? 'what are we making?' : 'shop', branch: atHome ? null : 'dev', open: false, onopen: () => undefined, menu }
  });
  flushSync();
};

describe('the chat top bar project pill', () => {
  it('draws the project pill without a desktop shell', () => {
    show(false, false);

    expect(document.querySelector('[data-testid=context-pill]')).not.toBeNull();
    expect(document.querySelector('[data-testid=project-name]')?.textContent).toBe('shop');
    expect(document.querySelector('[data-testid=context-pill]')?.textContent).toContain('dev');
  });

  it('draws no project pill in a project with a desktop shell', () => {
    show(true, false);

    expect(document.querySelector('[data-testid=context-pill]')).toBeNull();
    expect(document.querySelector('[data-testid=project-name]')).toBeNull();
  });

  it('keeps the pill at home with a desktop shell so recent projects stay reachable', () => {
    show(true, true);

    expect(document.querySelector('[data-testid=context-pill]')).not.toBeNull();
    expect(document.querySelector('[data-testid=project-name]')?.textContent).toBe('what are we making?');
  });
});
