import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanState, PlanWay, type PlanRow } from '../plan-login';
import PlanLogin from './PlanLogin.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (mounted) {
    unmount(mounted);
    mounted = null;
  }
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

function makeRow(overrides: Partial<PlanRow> = {}): PlanRow {
  return {
    agent: 'claude',
    label: 'Claude Code',
    way: PlanWay.PasteCode,
    state: PlanState.Out,
    url: null,
    code: null,
    problem: null,
    ...overrides
  };
}

function setValue(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

function render(rows: PlanRow[], handlers: Partial<{
  onstart: (agent: string) => void;
  oncode: (agent: string, code: string) => void;
  oncancel: (agent: string) => void;
  onleave: (agent: string) => void;
  onclose: () => void;
}> = {}) {
  const onstart = handlers.onstart ?? vi.fn();
  const oncode = handlers.oncode ?? vi.fn();
  const oncancel = handlers.oncancel ?? vi.fn();
  const onleave = handlers.onleave ?? vi.fn();
  const onclose = handlers.onclose ?? vi.fn();

  mounted = mount(PlanLogin, {
    target: document.body,
    props: { rows, onstart, oncode, oncancel, onleave, onclose }
  });
  flushSync();

  return { onstart, oncode, oncancel, onleave, onclose };
}

describe('PlanLogin', () => {
  it('renders the list screen with signed out and signed in rows', () => {
    const rows = [
      makeRow({ agent: 'claude', label: 'Claude Code', state: PlanState.Out }),
      makeRow({ agent: 'codex', label: 'Codex', way: PlanWay.ShowCode, state: PlanState.In })
    ];
    const { onstart, onleave } = render(rows);

    expect(document.body.textContent).toContain('use your own plan');
    expect(document.body.textContent).toContain("Sign in once. It stays on this project's computer in the Cloud, Feega does not save it.");
    expect(document.querySelector('[data-testid=plan-login-row-claude] svg')).not.toBeNull();
    expect(document.querySelector('[data-testid=plan-login-row-codex] svg')).not.toBeNull();
    expect(document.querySelector('[data-testid=plan-login-status-codex]')?.textContent).toContain('signed in');

    document.querySelector<HTMLButtonElement>('[data-testid=plan-login-start-claude]')!.click();
    expect(onstart).toHaveBeenCalledWith('claude');

    document.querySelector<HTMLButtonElement>('[data-testid=plan-login-leave-codex]')!.click();
    expect(onleave).toHaveBeenCalledWith('codex');
  });

  it('renders the PasteCode waiting screen, sends the code once, and clears it', () => {
    const url = 'https://claude.ai/login?code=abc';
    const { oncode } = render([
      makeRow({ state: PlanState.Waiting, way: PlanWay.PasteCode, url })
    ]);

    expect(document.body.textContent).toContain('sign in to Claude Code');

    const link = document.querySelector<HTMLAnchorElement>('[data-testid=plan-login-open-link]')!;
    expect(link.getAttribute('href')).toBe(url);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(link.textContent?.trim()).toBe('open the sign-in page');

    const input = document.querySelector<HTMLInputElement>('[data-testid=plan-login-code]')!;
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');

    const done = document.querySelector<HTMLButtonElement>('[data-testid=plan-login-done]')!;
    expect(done.disabled).toBe(true);

    setValue(input, '  SECRET-CODE  ');
    expect(done.disabled).toBe(false);

    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    flushSync();

    expect(oncode).toHaveBeenCalledTimes(1);
    expect(oncode).toHaveBeenCalledWith('claude', 'SECRET-CODE');
    expect(input.value).toBe('');
    expect(done.disabled).toBe(true);
  });

  it('hides the paste button when clipboard readText is missing and uses it when present', async () => {
    vi.stubGlobal('navigator', {});
    render([makeRow({ state: PlanState.Waiting, way: PlanWay.PasteCode, url: 'https://example.com' })]);
    expect(document.querySelector('[data-testid=plan-login-paste]')).toBeNull();

    unmount(mounted!);
    mounted = null;
    document.body.innerHTML = '';

    const readText = vi.fn().mockResolvedValue('  PASTED-123  ');
    vi.stubGlobal('navigator', { clipboard: { readText } });
    render([makeRow({ state: PlanState.Waiting, way: PlanWay.PasteCode, url: 'https://example.com' })]);

    const paste = document.querySelector<HTMLButtonElement>('[data-testid=plan-login-paste]')!;
    paste.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    flushSync();

    const input = document.querySelector<HTMLInputElement>('[data-testid=plan-login-code]')!;
    expect(readText).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('PASTED-123');
  });

  it('clears the code field and cancels when closing during login', () => {
    const { oncancel, onclose } = render([
      makeRow({ state: PlanState.Waiting, way: PlanWay.PasteCode, url: 'https://example.com' })
    ]);

    const input = document.querySelector<HTMLInputElement>('[data-testid=plan-login-code]')!;
    setValue(input, 'TEMP-CODE');

    document.querySelector<HTMLButtonElement>('[data-testid=plan-login-close]')!.click();
    flushSync();

    expect(input.value).toBe('');
    expect(oncancel).toHaveBeenCalledWith('claude');
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it('renders the ShowCode waiting screen with code, copy button, link, and quiet note', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const url = 'https://auth.example.com/device';

    render([
      makeRow({
        agent: 'codex',
        label: 'Codex',
        way: PlanWay.ShowCode,
        state: PlanState.Waiting,
        url,
        code: 'ABCD-1234'
      })
    ]);

    expect(document.querySelector('[data-testid=plan-login-show-code]')?.textContent).toBe('ABCD-1234');
    const link = document.querySelector<HTMLAnchorElement>('[data-testid=plan-login-open-link]')!;
    expect(link.getAttribute('href')).toBe(url);
    expect(document.querySelector('[data-testid=plan-login-auto-close]')?.textContent).toBe('This closes by itself when you are in.');

    document.querySelector<HTMLButtonElement>('[data-testid=plan-login-copy]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    flushSync();

    expect(writeText).toHaveBeenCalledWith('ABCD-1234');
  });

  it('renders opening and checking states', () => {
    render([makeRow({ state: PlanState.Opening })]);
    expect(document.querySelector('[data-testid=plan-login-opening]')?.textContent).toContain('Getting Claude Code ready.');

    unmount(mounted!);
    mounted = null;
    document.body.innerHTML = '';

    render([makeRow({ state: PlanState.Checking })]);
    expect(document.querySelector('[data-testid=plan-login-checking]')?.textContent).toBe('Checking your sign-in.');
  });

  it('renders the failed screen with problem and try again button', () => {
    const { onstart } = render([
      makeRow({ state: PlanState.Failed, problem: 'Bad code.' })
    ]);

    const problem = document.querySelector('[data-testid=plan-login-problem]')!;
    expect(problem.textContent?.trim()).toBe('Bad code.');

    document.querySelector<HTMLButtonElement>('[data-testid=plan-login-retry]')!.click();
    expect(onstart).toHaveBeenCalledWith('claude');
  });

  it('cancels a failed row when closing', () => {
    const { oncancel, onclose } = render([
      makeRow({ state: PlanState.Failed, problem: 'Bad code.' })
    ]);

    document.querySelector<HTMLButtonElement>('[data-testid=plan-login-close]')!.click();
    flushSync();

    expect(oncancel).toHaveBeenCalledWith('claude');
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it('keeps signed-in rows on the list screen with sign out until sign-in is started', () => {
    const { onleave } = render([
      makeRow({ agent: 'claude', label: 'Claude Code', state: PlanState.In })
    ]);

    expect(document.body.textContent).toContain('use your own plan');
    expect(document.querySelector('[data-testid=plan-login-status-claude]')?.textContent).toBe('signed in');

    document.querySelector<HTMLButtonElement>('[data-testid=plan-login-leave-claude]')!.click();
    expect(onleave).toHaveBeenCalledWith('claude');
  });

  it('shows active.problem under the code field on the paste screen', () => {
    const problemText = 'That code does not look valid. Paste the full code from your browser.';
    render([
      makeRow({
        state: PlanState.Waiting,
        way: PlanWay.PasteCode,
        url: 'https://claude.ai/login',
        problem: problemText
      })
    ]);

    const alert = document.querySelector('[data-testid=plan-login-problem]')!;
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent?.trim()).toBe(problemText);
  });
});
