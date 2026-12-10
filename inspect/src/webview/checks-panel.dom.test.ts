import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Check, Fix, Severity, type Finding } from '../audit';
import ChecksPanel from './ChecksPanel.svelte';

const TITLE: Finding = { check: Check.Title, severity: Severity.Error, label: 'Page has no title', fix: Fix.Seo };
const DESIGN: Finding = { check: Check.DesignMd, severity: Severity.Suggestion, label: 'Add DESIGN.md: the design rules', fix: Fix.None };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = (findings: Finding[], onfix = vi.fn()) => {
  mounted = mount(ChecksPanel, { target: document.body, props: { findings, onfix } });
  flushSync();

  return onfix;
};

describe('page checks panel', () => {
  it('says how many things can be improved, grouped by severity', () => {
    shown([TITLE, DESIGN]);

    expect(document.querySelector('[data-testid="checks-summary"]')?.textContent).toContain('2 things to improve');
    expect([...document.querySelectorAll('[data-testid="checks-group"]')].map((group) => group.getAttribute('data-severity'))).toEqual([Severity.Error, Severity.Suggestion]);
  });

  it('opens the fix for a finding that has one', () => {
    const onfix = shown([TITLE, DESIGN]);

    expect(document.querySelectorAll('[data-testid="checks-fix"]')).toHaveLength(1);
    (document.querySelector('[data-testid="checks-fix"]') as HTMLButtonElement).click();

    expect(onfix).toHaveBeenCalledWith(Fix.Seo);
  });

  it('says when nothing is left', () => {
    shown([]);

    expect(document.querySelector('[data-testid="checks-summary"]')?.textContent).toContain('Nothing to improve');
  });
});
