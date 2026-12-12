import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import IssueBadge from './IssueBadge.svelte';
import { IssueKind, Severity, pageProblems } from './site-issues';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const issue = (severity: Severity) => ({ kind: IssueKind.Console, severity, message: 'x', src: null, count: 1 });

function show(issues: ReturnType<typeof issue>[], state = { checked: true, changed: false }) {
  mounted = mount(IssueBadge, { target: document.body, props: { problems: pageProblems('/a', '/a', issues, state) } });
  flushSync();
}

describe('IssueBadge', () => {
  it('shows the count in the colour of the worst severity', () => {
    show([issue(Severity.Warning), issue(Severity.Error)]);
    const badge = document.querySelector('[data-testid="issue-badge"]')!;

    expect(badge.textContent?.trim()).toBe('2');
    expect(badge.getAttribute('data-severity')).toBe('error');
  });

  it('shows a quiet check for a page that was checked and is clean', () => {
    show([]);

    expect(document.querySelector('[data-testid="issue-clean"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="issue-badge"]')).toBeNull();
  });

  it('shows nothing for a page nobody checked yet', () => {
    show([], { checked: false, changed: false });

    expect(document.body.textContent?.trim()).toBe('');
    expect(document.querySelector('[data-testid="issue-clean"]')).toBeNull();
  });

  it('says in its title that the page changed', () => {
    show([issue(Severity.Warning)], { checked: true, changed: true });

    expect(document.querySelector('[data-testid="issue-badge"]')!.getAttribute('title')).toBe('1 problem, changed since');
  });
});
