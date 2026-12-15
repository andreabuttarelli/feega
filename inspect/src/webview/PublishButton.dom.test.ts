import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublishState } from '../messages';
import PublishButton from './PublishButton.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const PROMPT = 'Set up one-click Publish';

function shown(state: PublishState, extra: { url?: string; log?: string[] } = {}) {
  const calls = { publish: vi.fn(), agent: vi.fn(), copy: vi.fn(), open: vi.fn() };
  mounted = mount(PublishButton, { target: document.body, props: { publish: { state, prompt: PROMPT, ...extra }, onpublish: calls.publish, onagent: calls.agent, oncopy: calls.copy, onopen: calls.open } });
  flushSync();

  return calls;
}

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('Publish in the top bar', () => {
  it('starts a publish on click', () => {
    const calls = shown(PublishState.Idle);

    byId('publish-button')!.click();

    expect(calls.publish).toHaveBeenCalledOnce();
    expect(byId('publish-panel')).toBeNull();
  });

  it('the first time, offers the agent inside Feega, and a smaller copy for an external agent', () => {
    const calls = shown(PublishState.NeedsSetup);

    byId('publish-agent')!.click();
    shown(PublishState.NeedsSetup);
    byId('publish-copy')!.click();

    expect(calls.agent).toHaveBeenCalledWith(PROMPT);
    expect(byId('publish-agent')!.textContent).toContain('Ask your agent');
    expect(byId('publish-copy')!.textContent).toContain('Copy for your external agent');
  });

  it('shows Publishing while the deploy runs', () => {
    shown(PublishState.Running);

    expect(byId('publish-button')!.textContent).toContain('Publishing');
    expect((byId('publish-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('links the live site when the deploy is done', () => {
    const calls = shown(PublishState.Done, { url: 'https://shop.example.com' });

    byId('publish-url')!.click();

    expect(calls.open).toHaveBeenCalledWith('https://shop.example.com');
  });

  it('shows the last lines of a failed deploy and lets the agent fix it', () => {
    const calls = shown(PublishState.Failed, { log: ['Error: not logged in'] });

    byId('publish-agent')!.click();

    expect(byId('publish-log')!.textContent).toContain('Error: not logged in');
    expect(calls.agent.mock.calls[0][0]).toContain('Error: not logged in');
  });
});
