import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import DashboardView from './DashboardView.svelte';
import { DEFAULT_CONTROLS } from '../host/data/dashboard-controls';
import { ResultKind, type BlockResult, type DashboardResult } from '../host/data/dashboard-run';
import { snapshotOf } from './page-snapshot';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  document.head.querySelectorAll('style[data-test]').forEach((node) => node.remove());
});

const ran = { rows: null, ms: 0 };

const blocks: BlockResult[] = [
  { kind: ResultKind.Markdown, title: '', text: '# Q4\n\n[docs](https://feega.app/docs) [bad](javascript:alert(1))', span: 12, ran },
  { kind: ResultKind.Metric, title: 'MRR', value: 1200, delta: 10, spark: null, span: 3, ran },
  { kind: ResultKind.Table, title: 'Rows', columns: ['name'], rows: [{ name: 'Ada' }], span: 12, ran },
  { kind: ResultKind.Button, title: '', label: 'Sync now', span: 3, ran },
  { kind: ResultKind.Form, title: 'Invite', fields: [{ name: 'email', label: 'Email', type: 'text' as never }], submit: 'Send', span: 6, ran }
];

const page: DashboardResult = { id: 'q4', title: 'Q4 report', description: '', controls: null, state: DEFAULT_CONTROLS, options: {}, blocks, at: 0, page: true, autoUpdate: false };

function shown(result: DashboardResult = page) {
  const style = document.createElement('style');
  style.setAttribute('data-test', '');
  style.textContent = '.dash { display: flex; } .card { border: 1px solid; } .never-used { color: red; } .refresh:hover { color: blue; } @media (max-width: 600px) { .tile { width: 100%; } }';
  document.head.append(style);
  mounted = mount(DashboardView, { target: document.body, props: { result, onrefresh: () => undefined } });
  flushSync();

  return document.querySelector<HTMLElement>('[data-testid="dashboard-view"]')!;
}

describe('the snapshot of a page that is shared', () => {
  it('keeps what the reader sees: the title, the text, the numbers and the tables', () => {
    const html = snapshotOf(shown(), 'Q4 report', new Date('2026-12-20T10:00:00Z'));

    expect(html).toContain('Q4 report');
    expect(html).toContain('MRR');
    expect(html).toContain('Ada');
    expect(html).toContain('2026-12-20');
  });

  it('drops every control: buttons, forms, inputs and the refresh button, so no action can run from the link', () => {
    const html = snapshotOf(shown(), 'Q4 report', new Date());
    const doc = new DOMParser().parseFromString(html, 'text/html');

    expect(doc.querySelectorAll('button, form, input, select, textarea, script, iframe, object, embed').length).toBe(0);
    expect(html).not.toContain('Sync now');
    expect(html).not.toContain('Invite');
  });

  it('keeps no attribute that runs code or points anywhere but http and https', () => {
    const html = snapshotOf(shown(), 'Q4 report', new Date());
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const attributes = [...doc.body.querySelectorAll('*')].flatMap((node) => [...node.attributes].map((a) => a.name));

    expect(attributes.filter((name) => name.startsWith('on'))).toEqual([]);
    expect([...doc.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://feega.app/docs']);
  });

  it('is a standalone page with the styles it needs and none it does not', () => {
    const html = snapshotOf(shown(), 'Q4 report', new Date());

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain('.card');
    expect(html).toContain('max-width: 600px');
    expect(html).not.toContain('never-used');
  });

  it('escapes the title it puts in the head', () => {
    const html = snapshotOf(shown(), '</title><script>x</script>', new Date());

    expect(html).not.toContain('<script>');
  });
});
