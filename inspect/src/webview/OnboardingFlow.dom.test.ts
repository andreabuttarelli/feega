import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountState } from '../messages';
import OnboardingFlow from './OnboardingFlow.svelte';
import { Pace } from './onboarding-script';
import { projectReport } from './project-report';
import { IssueKind, Severity, pageProblems } from './site-issues';

type Props = Parameters<typeof mount<typeof OnboardingFlow>>[1]['props'];

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const page = (issues: IssueKind[]) => pageProblems('/', '/', issues.map((kind) => ({ kind, severity: Severity.Error, message: kind, src: null, count: 1 })), { checked: true, changed: false });

const flow = (props: Partial<Props> = {}) => {
  const calls = { onsignin: vi.fn(), oncancel: vi.fn(), oncontinue: vi.fn(), oninstall: vi.fn(), ondone: vi.fn(), onstep: vi.fn() };
  mounted = mount(OnboardingFlow, {
    target: document.body,
    props: { account: { state: AccountState.SignedOut }, facts: { framework: 'Astro', pages: 3, fonts: ['Inter'], colours: 4 }, report: null, provider: true, pace: Pace.Instant, target: () => null, ...calls, ...props }
  });
  flushSync();

  return calls;
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLElement | null;
const key = (name: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: name }));

describe('the first screen', () => {
  it('asks to sign in with Feega, and Sign in starts the existing flow', () => {
    const { onsignin } = flow();
    id('onboarding-sign-in')!.click();

    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(onsignin).toHaveBeenCalledOnce();
  });

  it('Skip moves to the chat and does not finish onboarding', () => {
    const { ondone } = flow();
    id('onboarding-close')!.click();
    flushSync();

    expect(id('onboarding-chat')).not.toBeNull();
    expect(ondone).not.toHaveBeenCalled();
  });

  it('Escape skips like the Skip button', () => {
    flow();
    key('Escape');
    flushSync();

    expect(id('onboarding-chat')).not.toBeNull();
  });

  it('goes straight to the chat when already signed in', () => {
    flow({ account: { state: AccountState.SignedIn } });

    expect(id('onboarding-chat')).not.toBeNull();
    expect(id('onboarding-sign-in')).toBeNull();
  });

  it('shows a cancel while the browser sign-in runs', () => {
    const { oncancel } = flow({ account: { state: AccountState.Waiting } });
    id('onboarding-cancel')!.click();

    expect(oncancel).toHaveBeenCalledOnce();
  });
});

describe('the chat', () => {
  const chat = (props: Partial<Props> = {}) => flow({ account: { state: AccountState.SignedIn }, ...props });

  it('talks about Feega and the colleagues while the scan runs, with no dead wait', () => {
    chat();

    expect(id('onboarding-chat')!.textContent).toContain('Astro');
    expect(id('onboarding-chat')!.textContent).toContain('AI design team');
    expect(id('onboarding-chat')!.textContent).not.toContain('looking at your pages');
    expect(document.querySelectorAll('[data-testid="onboarding-message"]')).toHaveLength(6);
    expect(id('onboarding-continue')).toBeNull();
  });

  it('lists the real issues and offers Continue', () => {
    chat({ report: projectReport([page([IssueKind.LinkBroken])]) });

    expect(id('onboarding-chat')!.textContent).toContain('Done: 1 page checked, 1 thing to improve.');
    expect(id('onboarding-chat')!.textContent).toContain('Broken link on /');
    expect(id('onboarding-continue')!.textContent).toBe('Continue');
  });

  it('does not freeze when two top issues read the same', () => {
    chat({ report: projectReport([page([IssueKind.LinkBroken]), page([IssueKind.LinkBroken])]) });

    expect(id('onboarding-chat')!.textContent).toContain('Done: 2 pages checked, 2 things to improve.');
    expect(id('onboarding-continue')).not.toBeNull();
  });

  it('Continue starts the team, then finishes onboarding', async () => {
    const { oncontinue, ondone } = chat({ report: projectReport([page([IssueKind.LinkBroken])]) });
    id('onboarding-continue')!.click();
    await vi.waitFor(() => expect(oncontinue).toHaveBeenCalledOnce());

    expect(ondone).toHaveBeenCalledWith('finished');
  });

  it('a clean site gets the same Continue', async () => {
    const { oncontinue } = chat({ report: projectReport([page([])]) });
    id('onboarding-continue')!.click();
    await vi.waitFor(() => expect(oncontinue).toHaveBeenCalledOnce());
  });

  it('without a coding agent it offers the install action', () => {
    const { oninstall } = chat({ report: projectReport([page([IssueKind.LinkBroken])]), provider: false });
    id('onboarding-install')!.click();

    expect(oninstall).toHaveBeenCalledOnce();
  });

  it('Escape skips the whole onboarding', () => {
    const { ondone } = chat();
    key('Escape');

    expect(ondone).toHaveBeenCalledWith('skipped');
  });

  it('ignores Escape while the install dialog is open on top', () => {
    const { ondone } = chat({ suspended: true });
    key('Escape');

    expect(ondone).not.toHaveBeenCalled();
  });
});

describe('the colleagues intros', () => {
  const logo = (app: string) => id('onboarding-chat')!.querySelector(`[data-testid="onboarding-app-${app}"]`);

  it('name the apps with a small logo inside the sentence', () => {
    flow({ account: { state: AccountState.SignedIn } });

    expect(logo('googleanalytics')).not.toBeNull();
    expect(logo('posthog')).not.toBeNull();
    expect(logo('googlesearchconsole')).not.toBeNull();
    expect(logo('posthog')!.closest('p')!.textContent).toContain('PostHog');
  });

  it('carry no button', () => {
    flow({ account: { state: AccountState.SignedIn } });

    expect(id('onboarding-chat')!.querySelectorAll('.bubble button, .bubble a')).toHaveLength(0);
  });
});
