import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeployTarget, type DeployFailure, type TargetFacts } from '../messages';
import PublishButton from './PublishButton.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const NOW = 10 * 60_000;

const facts = (target: DeployTarget, extra: Partial<TargetFacts> = {}): TargetFacts => ({ target, ready: false, prompt: `set up ${target}`, url: null, at: null, by: null, changes: null, ...extra });

function shown(targets: TargetFacts[], running: DeployTarget | null = null, failed: DeployFailure | null = null) {
  const calls = { info: vi.fn(), deploy: vi.fn(), agent: vi.fn(), copy: vi.fn(), open: vi.fn() };
  mounted = mount(PublishButton, { target: document.body, props: { publish: { targets, running, failed }, now: () => NOW, oninfo: calls.info, ondeploy: calls.deploy, onagent: calls.agent, oncopy: calls.copy, onopen: calls.open } });
  flushSync();

  return calls;
}

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const opened = () => (byId('publish-button')!.click(), flushSync());

describe('Publish in the top bar', () => {
  it('opens a panel on Production and asks the host for fresh facts', () => {
    const calls = shown([facts(DeployTarget.Staging), facts(DeployTarget.Production)]);

    opened();

    expect(calls.info).toHaveBeenCalledOnce();
    expect(byId('publish-tab-production')!.getAttribute('aria-selected')).toBe('true');
  });

  it('shows the address, the last deploy and the changes, and deploys the chosen target', () => {
    const calls = shown([facts(DeployTarget.Staging), facts(DeployTarget.Production, { ready: true, url: 'https://shop.example.com', at: NOW - 60_000, by: 'Ada', changes: 2 })]);
    opened();

    byId('publish-deploy')!.click();

    expect(byId('publish-url')!.textContent).toContain('shop.example.com');
    expect(byId('publish-last')!.textContent).toContain('1 min ago · by Ada');
    expect(byId('publish-changes')!.textContent).toContain('2 changes');
    expect(calls.deploy).toHaveBeenCalledWith(DeployTarget.Production);
  });

  it('a target without a script offers the agent inside Feega, and a smaller copy for an external agent', () => {
    const calls = shown([facts(DeployTarget.Staging), facts(DeployTarget.Production)]);
    opened();
    byId('publish-tab-staging')!.click();
    flushSync();

    byId('publish-agent')!.click();
    byId('publish-copy')!.click();

    expect(byId('publish-deploy')).toBeNull();
    expect(calls.agent).toHaveBeenCalledWith('set up staging');
    expect(calls.copy).toHaveBeenCalledWith('set up staging');
  });

  it('shows Deploying while the target runs', () => {
    shown([facts(DeployTarget.Staging), facts(DeployTarget.Production, { ready: true })], DeployTarget.Production);
    opened();

    expect(byId('publish-deploy')!.textContent).toContain('Deploying');
    expect((byId('publish-deploy') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the last lines of a failed deploy and lets the agent fix it', () => {
    const calls = shown([facts(DeployTarget.Staging), facts(DeployTarget.Production, { ready: true })], null, { target: DeployTarget.Production, log: ['Error: not logged in'] });
    opened();

    byId('publish-fix')!.click();

    expect(byId('publish-log')!.textContent).toContain('Error: not logged in');
    expect(calls.agent.mock.calls[0][0]).toContain('Error: not logged in');
  });
});
