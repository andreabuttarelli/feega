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

  const today = new Date().toLocaleDateString('en-CA');
  const used = (input: number, output = 0, cachedRead = 0) => ({ [today]: { input, output, cachedRead, cachedWrite: 0 } });
  const tokens = { codex: used(1000, 500), feega: used(4000, 0, 90_000) };
  const choices = () => [...panel().querySelectorAll<HTMLButtonElement>('[data-testid=usage-choice]')];
  const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
  const choose = (name: string) => {
    choices().find((each) => words(each).startsWith(name))!.click();
    flushSync();
  };
  const strokes = () => panel().querySelectorAll('path.stroke').length;

  it('draws the graph first and open, then every provider with Feega at the top', () => {
    show({ report: { ...EMPTY_REPORT, tokens } });

    const blocks = [...panel().querySelectorAll('section')];
    expect(blocks[0]!.querySelector('[data-testid=usage-graph]')).not.toBeNull();
    expect(blocks[1]!.textContent).toContain('Feega');
    expect(blocks[1]!.textContent).toContain('sign in to see your credits');
    expect(blocks[2]!.textContent).toContain('Codex');
  });

  it('draws one line per provider, with no line or bar for all', () => {
    show({ report: { ...EMPTY_REPORT, tokens } });

    expect(strokes()).toBe(2);
    expect(panel().querySelector('rect.bar')).toBeNull();
    expect(choices().map(words)).toEqual(['all 96k', 'Feega 94k', 'Codex 1.5k']);
    expect(panel().textContent).toContain(`${(95_500).toLocaleString()} tokens in the last 30 days`);
  });

  it('marks a single day with dots and ranks the providers in the tooltip', () => {
    show({ report: { ...EMPTY_REPORT, tokens } });

    expect(panel().querySelectorAll('circle.dot')).toHaveLength(2);

    const hits = panel().querySelectorAll('rect.hit');
    hits[hits.length - 1]!.dispatchEvent(new Event('pointerenter'));
    flushSync();

    const rows = [...panel().querySelectorAll('.tip text:not(.tip-head)')].map(words);
    expect(rows).toEqual(['Feega: 94k', 'Codex: 1.5k']);
  });

  it('leaves cached off for one provider until asked, its number always shown', () => {
    show({ report: { ...EMPTY_REPORT, tokens } });
    choose('Feega');

    const cached = () => panel().querySelector<HTMLButtonElement>('[data-testid=usage-cached]')!;
    expect(strokes()).toBe(2);
    expect(cached().getAttribute('aria-pressed')).toBe('false');
    expect(words(cached())).toContain((90_000).toLocaleString());

    cached().click();
    flushSync();

    expect(strokes()).toBe(3);
    expect(cached().getAttribute('aria-pressed')).toBe('true');
  });
});
