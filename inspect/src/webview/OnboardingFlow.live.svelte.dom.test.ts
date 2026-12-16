import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountState } from '../messages';
import OnboardingFlow from './OnboardingFlow.svelte';
import { Pace } from './onboarding-script';
import { partialReport, type ProjectReport } from './project-report';
import { IssueKind, Severity, pageProblems } from './site-issues';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

const found = (route: string, checked: boolean, kinds: IssueKind[] = []) =>
  pageProblems(route, route, kinds.map((kind) => ({ kind, severity: Severity.Error, message: kind, src: null, count: 1 })), { checked, changed: false });

function live(provider = true) {
  const input = $state<{ report: ProjectReport | null }>({ report: null });
  const calls = { onsuggest: vi.fn(), ondesign: vi.fn(), oninstall: vi.fn(), ondone: vi.fn() };
  mounted = mount(OnboardingFlow, {
    target: document.body,
    props: {
      account: { state: AccountState.SignedIn },
      facts: { framework: 'Astro', pages: 3, fonts: [], colours: 0 },
      get report() {
        return input.report;
      },
      provider,
      pace: Pace.Instant,
      target: () => null,
      onsignin: vi.fn(),
      oncancel: vi.fn(),
      onstep: vi.fn(),
      ...calls
    }
  });
  flushSync();

  return { input, calls };
}

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLElement | null;
const messages = () => [...document.querySelectorAll('[data-testid="onboarding-message"]')].map((one) => one.textContent ?? '');

describe('the chat while the scan runs', () => {
  it('offers Suggest fixes on a partial report, before the scan completes', () => {
    const { input } = live();
    input.report = partialReport([found('/pricing', true, [IssueKind.LinkBroken]), found('/', false), found('/faq', false)]);
    flushSync();

    expect(id('onboarding-chat')!.textContent).toContain('So far I checked 1 of 3 pages and found 1 thing to improve.');
    expect(id('onboarding-chat')!.textContent).toContain('Broken link on /pricing');
    expect(id('onboarding-progress')!.textContent).toContain('checking 1 / 3');
    expect(id('onboarding-suggest')).not.toBeNull();
    expect(id('onboarding-chat')!.textContent).toContain('Nothing changes until you approve.');
  });

  it('updates the numbers in place when the scan completes, without a new message', () => {
    const { input } = live();
    input.report = partialReport([found('/pricing', true, [IssueKind.LinkBroken]), found('/', false), found('/faq', false)]);
    flushSync();
    const before = messages().length;
    input.report = partialReport([found('/pricing', true, [IssueKind.LinkBroken]), found('/', true), found('/faq', true, [IssueKind.TapSmall])]);
    flushSync();

    expect(messages()).toHaveLength(before);
    expect(messages().at(-1)).toContain('Done: 3 pages checked, 2 things to improve.');
    expect(id('onboarding-progress')).toBeNull();
    expect(id('onboarding-suggest')).not.toBeNull();
  });

  it('Suggest fixes works mid-scan', async () => {
    const { input, calls } = live();
    input.report = partialReport([found('/pricing', true, [IssueKind.LinkBroken]), found('/', false)]);
    flushSync();
    id('onboarding-suggest')!.click();
    await vi.waitFor(() => expect(calls.onsuggest).toHaveBeenCalledOnce());

    expect(calls.ondone).toHaveBeenCalledWith('finished');
  });

  it('says the pages look clean so far and offers the design pass', () => {
    const { input } = live();
    input.report = partialReport([found('/', true), found('/faq', false)]);
    flushSync();

    expect(id('onboarding-chat')!.textContent).toContain('They look clean.');
    expect(id('onboarding-design')).not.toBeNull();
    expect(id('onboarding-suggest')).toBeNull();
  });

  it('offers the install action on a partial report when there is no coding agent', () => {
    const { input } = live(false);
    input.report = partialReport([found('/pricing', true, [IssueKind.LinkBroken]), found('/', false)]);
    flushSync();

    expect(id('onboarding-install')).not.toBeNull();
    expect(id('onboarding-suggest')).toBeNull();
  });

  it('offers a CTA after the hurry delay even when nothing was checked', async () => {
    vi.useFakeTimers();
    live();

    expect(id('onboarding-design')).toBeNull();

    await vi.advanceTimersByTimeAsync(10000);
    flushSync();

    expect(id('onboarding-chat')!.textContent).toContain('Still checking your 3 pages. Nothing found yet.');
    expect(id('onboarding-design')).not.toBeNull();
  });
});
