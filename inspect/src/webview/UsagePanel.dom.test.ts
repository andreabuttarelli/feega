import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UsagePanel from './UsagePanel.svelte';
import { EMPTY_REPORT } from './usage-view';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const AGENTS = [{ id: 'codex', label: 'Codex', installed: true, install: '', adapter: true }] as never[];

const show = (over: Record<string, unknown> = {}) => {
  const opener = document.body.appendChild(document.createElement('button'));
  opener.focus();
  const ports = { onclose: vi.fn(), onbuy: vi.fn(), onsignin: vi.fn(), onperiod: vi.fn() };
  mounted = mount(UsagePanel, { target: document.body, props: { report: EMPTY_REPORT, credits: null, agents: AGENTS, signedIn: false, by: 'day' as never, ...ports, ...over } });
  flushSync();

  return { opener, ...ports };
};

const panel = () => document.querySelector('[data-testid=usage-panel]')!;

describe('the usage panel', () => {
  it('is a named dialog that takes focus, and Escape gives it back', () => {
    const { opener, onclose } = show();

    expect(panel().getAttribute('role')).toBe('dialog');
    expect(panel().getAttribute('aria-label')).toBe('usage');
    expect(document.activeElement).toBe(panel());

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(onclose).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(opener);
  });

  it('asks to sign in for Feega credits and still lists own agents', () => {
    const { onsignin } = show();

    expect(panel().textContent).toContain('sign in to see your credits');
    expect(panel().textContent).toContain('Codex');
    panel().querySelector<HTMLButtonElement>('[data-testid=usage-signin]')!.click();

    expect(onsignin).toHaveBeenCalledOnce();
  });

  it('shows credits left, the month and a way to buy', () => {
    const credits = { balance: 1840, buyUrl: 'https://oh.test/b', enabled: true, monthly: 1340, monthlyTotal: 2000 };
    const { onbuy } = show({ signedIn: true, credits });

    expect(panel().textContent).toContain(`${(1840).toLocaleString()} credits left`);
    expect(panel().textContent).toContain(`includes ${(500).toLocaleString()} top-up credits`);
    expect(panel().querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('33');
    panel().querySelector<HTMLButtonElement>('[data-testid=usage-buy]')!.click();

    expect(onbuy).toHaveBeenCalledOnce();
  });
});
