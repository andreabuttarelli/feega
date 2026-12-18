import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import RunBanner from './RunBanner.svelte';
import { BannerAction } from './run-banner';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const run: RunView = { id: 'r1', chat: 'c1', agent: 'Codex', branch: 'b', prompt: 'p', status: RunStatus.Working, summary: '', plan: [], files: [], conflicts: [], note: null, pr: null };

const banner = (props: Partial<Parameters<typeof RunBanner>[1]> = {}) => {
  const onaction = vi.fn();
  mounted = mount(RunBanner, { target: document.body, props: { run, entered: null, onaction, ...props } });
  flushSync();

  return onaction;
};

describe('the run banner', () => {
  it('is absent without a run', () => {
    banner({ run: null });

    expect(q('run-banner')).toBeNull();
  });

  it('says the agent works in its own copy and follows on click', () => {
    const onaction = banner();

    expect(q('run-banner-text')?.textContent).toBe('Working in its own copy · Follow live');
    q('run-banner-follow')!.click();

    expect(onaction).toHaveBeenCalledWith(BannerAction.Follow);
  });

  it('goes back to the main checkout while following', () => {
    const onaction = banner({ entered: { run: 'r1', agent: 'Codex', label: 'r1', following: true } });

    expect(q('run-banner-text')?.textContent).toBe('Following Codex');
    q('run-banner-back')!.click();

    expect(onaction).toHaveBeenCalledWith(BannerAction.Back);
    expect(q('run-banner-follow')).toBeNull();
  });

  it('offers apply once the run is ready', () => {
    const onaction = banner({ run: { ...run, status: RunStatus.Review } });

    q('run-banner-apply')!.click();

    expect(q('run-banner-follow')).not.toBeNull();
    expect(onaction).toHaveBeenCalledWith(BannerAction.Apply);
  });
});
