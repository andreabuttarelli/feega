import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Check, Fix, Severity, type Finding } from '../audit';
import ChecksMenu from './ChecksMenu.svelte';

const TITLE: Finding = { check: Check.Title, severity: Severity.Error, label: 'Page has no title', fix: Fix.Seo };
const DESIGN: Finding = { check: Check.DesignMd, severity: Severity.Suggestion, label: 'Add DESIGN.md: the design rules', fix: Fix.None };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = (findings: Finding[], onfix = vi.fn(), onshow = vi.fn()) => {
  mounted = mount(ChecksMenu, { target: document.body, props: { findings, onfix, onshow } });
  flushSync();

  return onfix;
};

const button = () => document.querySelector('[data-testid="checks-button"]') as HTMLButtonElement;
const popover = () => document.querySelector('[data-testid="checks-popover"]');
const open = async () => {
  button().click();
  await vi.waitFor(() => expect(popover()).not.toBeNull());
};

describe('page checks in the top bar', () => {
  it('shows the count coloured by the worst severity', () => {
    shown([TITLE, DESIGN]);

    expect(document.querySelector('[data-testid="checks-badge"]')?.textContent).toBe('2');
    expect(button().getAttribute('data-severity')).toBe(Severity.Error);
  });

  it('shows no count when nothing is left', () => {
    shown([]);

    expect(document.querySelector('[data-testid="checks-badge"]')).toBeNull();
    expect(button().getAttribute('data-severity')).toBe('none');
  });

  it('keeps the list closed until the indicator is clicked', async () => {
    shown([TITLE]);

    expect(popover()).toBeNull();
    await open();

    expect(popover()?.querySelector('[data-testid="checks-panel"]')).not.toBeNull();
  });

  it('asks to refresh the project files when opened', async () => {
    const onshow = vi.fn();
    shown([TITLE], vi.fn(), onshow);

    await open();

    expect(onshow).toHaveBeenCalledOnce();
  });

  it('closes on Escape', async () => {
    shown([TITLE]);
    await open();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    await vi.waitFor(() => expect(popover()).toBeNull());
  });

  it('opens the fix and closes the list', async () => {
    const onfix = shown([TITLE]);
    await open();

    (document.querySelector('[data-testid="checks-fix"]') as HTMLButtonElement).click();

    expect(onfix).toHaveBeenCalledWith(Fix.Seo);
    await vi.waitFor(() => expect(popover()).toBeNull());
  });
});
