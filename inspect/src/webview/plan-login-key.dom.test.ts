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

const URL = 'https://opencode.ai/auth';

function makeRow(overrides: Partial<PlanRow> = {}): PlanRow {
  return {
    agent: 'opencode',
    label: 'OpenCode',
    way: PlanWay.Key,
    state: PlanState.Waiting,
    url: URL,
    code: null,
    problem: null,
    ...overrides
  };
}

function render(rows: PlanRow[]) {
  const onstart = vi.fn();
  const oncode = vi.fn();
  const oncancel = vi.fn();
  const onleave = vi.fn();
  const onclose = vi.fn();
  mounted = mount(PlanLogin, { target: document.body, props: { rows, onstart, oncode, oncancel, onleave, onclose } });
  flushSync();

  return { onstart, oncode, oncancel, onleave, onclose };
}

describe('PlanLogin with a key', () => {
  it('shows the key card with the two steps and a password field', () => {
    const { oncode } = render([makeRow()]);

    expect(document.body.textContent).toContain('sign in to OpenCode');
    expect(document.body.textContent).toContain('1. Get your key on opencode.ai');
    expect(document.body.textContent).toContain('2. Paste your key here');
    const link = document.querySelector<HTMLAnchorElement>('[data-testid=plan-login-open-link]')!;
    expect(link.getAttribute('href')).toBe(URL);
    const input = document.querySelector<HTMLInputElement>('[data-testid=plan-login-code]')!;
    expect(input.getAttribute('type')).toBe('password');
    expect(input.getAttribute('autocomplete')).toBe('off');

    input.value = '  SK-KEY-123456  ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    flushSync();

    expect(oncode).toHaveBeenCalledWith('opencode', 'SK-KEY-123456');
    expect(input.value).toBe('');
  });

  it('shows the problem under the key field', () => {
    const problem = 'That key does not look valid. Paste the full key from opencode.ai.';
    render([makeRow({ problem })]);

    const alert = document.querySelector('[data-testid=plan-login-problem]')!;
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent?.trim()).toBe(problem);
  });

  it('lists providers, picks one for key entry, and confirms disconnect for connected ones', () => {
    const providers = [
      { id: 'opencode-go', label: 'OpenCode Go', url: 'https://opencode.ai/auth', connected: true },
      { id: 'anthropic', label: 'Anthropic', url: 'https://console.anthropic.com/settings/keys', connected: false }
    ];
    const { oncode, onleave } = render([makeRow({ providers })]);

    expect(document.body.textContent).toContain('OpenCode Go');
    expect(document.body.textContent).toContain('Anthropic');

    document.querySelector<HTMLButtonElement>('[data-testid=opencode-provider-anthropic]')!.click();
    flushSync();

    const link = document.querySelector<HTMLAnchorElement>('[data-testid=plan-login-open-link]')!;
    expect(link.getAttribute('href')).toBe('https://console.anthropic.com/settings/keys');

    const input = document.querySelector<HTMLInputElement>('[data-testid=plan-login-code]')!;
    input.value = 'sk-ant-123456';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    flushSync();

    expect(oncode).toHaveBeenCalledWith('opencode', 'sk-ant-123456', 'anthropic');

    document.querySelector<HTMLButtonElement>('[data-testid=opencode-other-providers]')!.click();
    flushSync();
    document.querySelector<HTMLButtonElement>('[data-testid=opencode-provider-opencode-go]')!.click();
    flushSync();
    expect(document.body.textContent).toContain('Disconnect OpenCode Go?');

    document.querySelector<HTMLButtonElement>('[data-testid=opencode-disconnect-confirm]')!.click();
    flushSync();
    expect(onleave).toHaveBeenCalledWith('opencode', 'opencode-go');
  });
});
