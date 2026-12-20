import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardView from './DashboardView.svelte';
import DataBar from './DataBar.svelte';
import { DataKind } from './data-mode';
import { DEFAULT_CONTROLS, Range, type ControlState } from '../host/data/dashboard-controls';
import { ResultKind, type BlockResult, type DashboardResult } from '../host/data/dashboard-run';
import { ChartStyle } from '../host/data/dashboard-spec';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const controls = { ranges: [Range.Week, Range.Month, Range.Custom], range: Range.Month, compare: true, filters: ['channel'] };

const result = (blocks: BlockResult[], over: Partial<DashboardResult> = {}): DashboardResult => ({ id: 'g', title: 'Growth', description: '', controls: null, state: DEFAULT_CONTROLS, options: {}, blocks, at: 0, ...over });

const show = (res: DashboardResult, oncontrols: (state: ControlState) => void = () => undefined) => {
  mounted = mount(DashboardView, { target: document.body, props: { result: res, onrefresh: () => undefined, oncontrols } });
  flushSync();
};

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];

describe('the dashboard grid', () => {
  it('places a block on the span it asks for and starts a titled section once', () => {
    show(result([
      { kind: ResultKind.Metric, title: 'Visits', value: 4, delta: 10, spark: [1, 2, 3], span: 3, section: 'Traffic' },
      { kind: ResultKind.Metric, title: 'Signups', value: 2, delta: null, spark: null, span: 3, section: 'Traffic' },
      { kind: ResultKind.Markdown, title: '', text: 'hi', span: 12, section: 'Notes' }
    ]));

    expect(all('dashboard-section').map((s) => s.textContent)).toEqual(['Traffic', 'Notes']);
    expect(all('block-metric')[0].getAttribute('style')).toContain('--span: 3');
    expect(q('block-spark')).not.toBeNull();
  });
});

describe('the shared controls', () => {
  it('shows none for a view without controls', () => {
    show(result([]));

    expect(document.querySelector('[data-testid="dashboard-controls"]')).toBeNull();
  });

  it('asks for a new range, compare and filter when the viewer changes them', () => {
    const onchange = vi.fn();
    show(result([], { controls, options: { channel: ['ads', 'seo'] } }), onchange);

    q('range-7d').click();
    (q('compare-toggle') as HTMLInputElement).click();
    const select = q('filter-channel') as HTMLSelectElement;
    select.value = 'ads';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(onchange.mock.calls.map(([state]) => state)).toEqual([
      { ...DEFAULT_CONTROLS, range: Range.Week },
      { ...DEFAULT_CONTROLS, compare: true },
      { ...DEFAULT_CONTROLS, filters: { channel: 'ads' } }
    ]);
  });

  it('shows the date fields only for a custom range', () => {
    show(result([], { controls, state: { ...DEFAULT_CONTROLS, range: Range.Custom } }));

    expect(q('range-from')).not.toBeNull();
  });
});

describe('the blocks', () => {
  it('sorts a table when its header is clicked', () => {
    show(result([{ kind: ResultKind.Table, title: 'T', columns: ['n', 'v'], rows: [{ n: 'a', v: 1 }, { n: 'b', v: 9 }], span: 12 }]));

    all('table-head')[1].click();
    flushSync();

    expect([...document.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent)).toEqual(['b', 'a']);
  });

  it('draws a chart with a legend for several series, and a tip on hover', () => {
    show(result([{ kind: ResultKind.Chart, title: 'C', chart: ChartStyle.Stacked, labels: ['2026-12-01', '2026-12-02'], series: [{ name: 'ads', values: [1, 2] }, { name: 'seo', values: [3, 1] }], span: 12 }]));

    expect(q('chart-legend').textContent).toContain('seo');
    document.querySelector('.hit')!.dispatchEvent(new Event('pointerenter', { bubbles: true }));
    flushSync();

    expect(q('chart-tip').textContent).toContain('2026-12-01');
  });

  it('draws funnel steps, top items, donut slices and cohort cells', () => {
    show(result([
      { kind: ResultKind.Funnel, title: 'F', steps: [{ label: 'visit', count: 4, step: null, overall: 100 }, { label: 'signup', count: 1, step: 25, overall: 25 }], span: 6 },
      { kind: ResultKind.Top, title: 'T', items: [{ label: '/a', value: 5, delta: 10 }], span: 6 },
      { kind: ResultKind.Donut, title: 'D', slices: [{ label: 'x', value: 3 }, { label: 'y', value: 1 }], span: 4 },
      { kind: ResultKind.Cohort, title: 'C', periods: ['0', '1'], rows: [{ cohort: 'W1', cells: [100, null] }], span: 12 }
    ]));

    expect([all('funnel-step').length, all('top-item').length, all('donut-slice').length, all('cohort-cell').length]).toEqual([2, 1, 2, 2]);
    expect(q('block-funnel').textContent).toContain('25% of the step before');
  });
});

describe('the Data list', () => {
  it('reports a view dropped on another', () => {
    const onmove = vi.fn();
    mounted = mount(DataBar, { target: document.body, props: { lists: { tables: [], views: [{ kind: DataKind.Dashboard, id: 'a', title: 'A' }, { kind: DataKind.Dashboard, id: 'b', title: 'B' }] }, selection: null, onpick: () => undefined, onmove } });
    flushSync();

    const [first, second] = all('data-view-item');
    second.dispatchEvent(new Event('dragstart', { bubbles: true }));
    first.parentElement!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));

    expect(onmove).toHaveBeenCalledWith('b', 'a');
  });
});
