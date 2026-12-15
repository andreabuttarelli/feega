import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProjectReportCard from './ProjectReportCard.svelte';
import { IssueKind, Severity, pageProblems } from './site-issues';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const issue = { kind: IssueKind.TitleLong, severity: Severity.Warning, message: 'The main title has 15 words', src: 'src/Hero.tsx:3:5', count: 1 };
const page = pageProblems('/', '/', [issue], { checked: true, changed: false });

function shown(report = { pages: 4, total: 1, top: [{ page, issue }] }) {
  const props = { report, onissue: vi.fn(), onfix: vi.fn(), onall: vi.fn(), onclose: vi.fn() };
  mounted = mount(ProjectReportCard, { target: document.body, props });
  flushSync();

  return props;
}

describe('project report card', () => {
  it('sums up the pages and shows each problem with its reason', () => {
    shown();

    expect(document.body.textContent).toContain('4 pages');
    expect(document.body.textContent).toContain('The main title has 15 words');
  });

  it('opens the problem, asks the agent with the reason, or closes', () => {
    const props = shown();

    document.querySelector<HTMLButtonElement>('[data-testid=report-issue]')!.click();
    document.querySelector<HTMLButtonElement>('[data-testid=report-fix]')!.click();
    document.querySelector<HTMLButtonElement>('[data-testid=report-close]')!.click();

    expect(props.onissue).toHaveBeenCalledWith(page, issue);
    expect(props.onfix.mock.calls[0][0]).toContain('The main title has 15 words');
    expect(props.onclose).toHaveBeenCalled();
  });

  it('invites a review of the fixes agents are preparing', () => {
    const onreview = vi.fn();
    mounted = mount(ProjectReportCard, { target: document.body, props: { report: { pages: 4, total: 1, top: [{ page, issue }] }, fixing: 2, onreview, onissue: vi.fn(), onfix: vi.fn(), onall: vi.fn(), onclose: vi.fn() } });
    flushSync();

    expect(document.body.textContent).toContain('2 fixes on the way');
    document.querySelector<HTMLButtonElement>('[data-testid=report-review]')!.click();
    expect(onreview).toHaveBeenCalled();
  });

  it('says so when the site is clean', () => {
    shown({ pages: 3, total: 0, top: [] });

    expect(document.body.textContent).toContain('No problems');
  });
});
