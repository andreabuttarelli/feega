import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Check, Fix, Severity, type Finding } from '../audit';
import ChecksMenu from './ChecksMenu.svelte';
import { AuditState } from '../host/design-audit/design-audit';

const TITLE: Finding = { check: Check.Title, severity: Severity.Error, label: 'Page has no title', fix: Fix.Seo };
const DESIGN: Finding = { check: Check.DesignMd, severity: Severity.Suggestion, label: 'Add DESIGN.md: the design rules', fix: Fix.None };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const seo = createRawSnippet(() => ({ render: () => '<div data-testid="seo-editor">SEO</div>' }));

const shown = (findings: Finding[], onshow = vi.fn()) => {
  mounted = mount(ChecksMenu, { target: document.body, props: { findings, onshow, seo } });
  flushSync();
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
    shown([TITLE], onshow);

    await open();

    expect(onshow).toHaveBeenCalledOnce();
  });

  it('closes on Escape', async () => {
    shown([TITLE]);
    await open();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    await vi.waitFor(() => expect(popover()).toBeNull());
  });

  it('opens the page SEO editor in the same popover from a fix', async () => {
    shown([TITLE]);
    await open();

    (document.querySelector('[data-testid="checks-fix"]') as HTMLButtonElement).click();

    await vi.waitFor(() => expect(popover()?.querySelector('[data-testid="seo-editor"]')).not.toBeNull());
    expect(popover()?.querySelector('[data-testid="checks-panel"]')).toBeNull();
  });

  it('reaches the page SEO editor without any finding', async () => {
    shown([]);
    await open();

    (document.querySelector('[data-testid="checks-seo"]') as HTMLButtonElement).click();

    await vi.waitFor(() => expect(popover()?.querySelector('[data-testid="seo-editor"]')).not.toBeNull());
  });

  it('goes back from the SEO editor to the checks', async () => {
    shown([TITLE]);
    await open();
    (document.querySelector('[data-testid="checks-seo"]') as HTMLButtonElement).click();

    await vi.waitFor(() => expect(document.querySelector('[data-testid="checks-back"]')).not.toBeNull());
    (document.querySelector('[data-testid="checks-back"]') as HTMLButtonElement).click();

    await vi.waitFor(() => expect(popover()?.querySelector('[data-testid="checks-panel"]')).not.toBeNull());
  });

  it('shows the design score and one line per category after an audit', async () => {
    const score = { score: 62, letter: 'D', categories: [{ id: 'typography', label: 'Typography', score: 70, reason: '12 sizes' }, { id: 'slop', label: 'AI slop', score: 43, reason: 'AI-made' }] };
    mounted = mount(ChecksMenu, { target: document.body, props: { findings: [], onshow: vi.fn(), seo, design: { state: AuditState.Ready, running: false, score } } });
    flushSync();
    await open();

    expect(document.querySelector('[data-testid="design-score-total"]')?.textContent).toBe('62');
    expect([...document.querySelectorAll('[data-testid="design-score-category"]')].map((row) => row.textContent)).toEqual(['Typography70', 'AI slop43']);
  });

  it('shows no score before an audit', async () => {
    shown([]);
    await open();

    expect(document.querySelector('[data-testid="design-score"]')).toBeNull();
  });
});
