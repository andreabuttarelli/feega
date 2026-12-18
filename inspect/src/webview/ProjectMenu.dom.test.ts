import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Layout } from '../host/workspace-model';
import ProjectMenu from './ProjectMenu.svelte';

const WORKSPACE = {
  layout: Layout.Siblings,
  current: 'landing',
  projects: [
    { name: 'web', path: 'app.example', framework: 'Next.js', icon: null },
    { name: 'docs', path: 'landing', framework: 'Astro', icon: null }
  ]
};

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (workspace = WORKSPACE, onpick = vi.fn()) => {
  mounted = mount(ProjectMenu, { target: document.body, props: { workspace, onpick } });
  flushSync();

  return onpick;
};

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const all = (id: string) => [...document.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];
const open = async () => {
  q('project-button')!.click();
  await vi.waitFor(() => expect(q('project-popover')).not.toBeNull());
};

describe('the project switcher in the Pages header', () => {
  it('names the current project', () => {
    show();

    expect(q('project-name')?.textContent).toBe('docs');
  });

  it('lists every project with its framework and marks the current one', async () => {
    show();
    await open();

    expect(all('project-item').map((row) => row.dataset.project)).toEqual(['app.example', 'landing']);
    expect(all('project-item').map((row) => row.textContent)).toEqual([expect.stringContaining('Next.js'), expect.stringContaining('Astro')]);
    expect(all('project-item').find((row) => row.dataset.project === 'landing')?.hasAttribute('disabled')).toBe(true);
  });

  it('picks another project', async () => {
    const onpick = show();
    await open();
    all('project-item')[0].click();

    expect(onpick).toHaveBeenCalledWith('app.example');
  });

  it('is absent without a workspace', () => {
    mounted = mount(ProjectMenu, { target: document.body, props: { workspace: null, onpick: vi.fn() } });
    flushSync();

    expect(q('project-button')).toBeNull();
  });
});
