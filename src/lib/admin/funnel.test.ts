import { describe, expect, it } from 'vitest';
import { buildFunnel, classifyInstall, FunnelNode, nodeId, Step } from './funnel';
import type { UsageRow } from './usage-row';

const RANGE = { from: '2026-12-01', to: '2026-12-05' };
const NO_FILTERS = { surface: '', os: '', framework: '' };

let counter = 0;

const row = (install: string, event: string, at: string, extra: Partial<UsageRow> = {}): UsageRow => ({
  id: `e${++counter}`,
  created_at: `${at}Z`,
  install_id: install,
  session_id: 's1',
  event,
  ext_version: '0.5.9',
  editor: 'npx',
  os: 'darwin',
  framework: 'next',
  country: 'IT',
  error_class: null,
  error_hint: null,
  area: null,
  ci: null,
  ...extra
});

const at = (minute: number, day = '2026-12-02') => `${day}T10:${String(minute).padStart(2, '0')}:00`;

type Spec = [string, number, Partial<UsageRow>?];

const events = (install: string, ...specs: Spec[]) => specs.map(([name, minute, extra]) => row(install, name, at(minute), extra));

const journey = (install: string, ...rest: Spec[]) => events(install, ['install', 0], ['opened', 1], ...rest);

describe('classifyInstall', () => {
  it('walks the main path and stops at the last step reached', () => {
    const walk = classifyInstall(journey('a', ['project_detected', 2], ['preview_ready', 3]));

    expect(walk.visited).toEqual([Step.Install, Step.Opened, Step.ProjectDetected, Step.PreviewReady, nodeId(FunnelNode.Left, Step.PreviewReady)]);
  });

  it('infers earlier steps from a later event', () => {
    const walk = classifyInstall(events('a', ['install', 0], ['preview_ready', 3]));

    expect(walk.visited).toContain(Step.Opened);
    expect(walk.visited).toContain(Step.ProjectDetected);
  });

  it('ends in a reason node when the dev server failed', () => {
    const walk = classifyInstall(journey('a', ['project_detected', 2], ['dev_server_failed', 3, { error_class: 'missing_module' }]));

    expect(walk.visited.slice(-2)).toEqual([Step.DevServerFailed, nodeId(FunnelNode.Reason, Step.DevServerFailed, 'missing_module')]);
  });

  it('counts a failure that was later recovered as a pass', () => {
    const walk = classifyInstall(journey('a', ['project_detected', 2], ['dev_server_failed', 3, { error_class: 'timeout' }], ['preview_ready', 5]));

    expect(walk.visited).toContain(Step.PreviewReady);
    expect(walk.visited).not.toContain(Step.DevServerFailed);
  });

  it('ends in the dev server failure even when no project was detected', () => {
    const walk = classifyInstall(journey('a', ['dev_server_failed', 2, { error_class: 'missing_module' }]));

    expect(walk.visited.slice(-2)).toEqual([Step.DevServerFailed, nodeId(FunnelNode.Reason, Step.DevServerFailed, 'missing_module')]);
  });

  it('uses the unknown reason when an error carries no class', () => {
    const walk = classifyInstall(journey('a', ['no_project', 2]));

    expect(walk.visited.at(-1)).toBe(nodeId(FunnelNode.Reason, Step.NoProject, 'unknown'));
  });

  it('marks an install that went quiet after opening as left without error', () => {
    const walk = classifyInstall(journey('a'));

    expect(walk.visited.at(-1)).toBe(nodeId(FunnelNode.Left, Step.Opened));
  });

  it('reaches repeat on a second edit', () => {
    const walk = classifyInstall(journey('a', ['project_detected', 2], ['preview_ready', 3], ['element_selected', 4], ['first_edit', 5], ['edit', 5], ['edit', 6]));

    expect(walk.visited).toContain(Step.Repeat);
  });

  it('reaches repeat when seen on a later day', () => {
    const walk = classifyInstall([...journey('a', ['project_detected', 2], ['preview_ready', 3], ['element_selected', 4], ['first_edit', 5]), row('a', 'session_start', at(1, '2026-12-03'))]);

    expect(walk.visited.at(-1)).toBe(Step.Repeat);
  });

  it('does not reach repeat on a single edit the same day', () => {
    const walk = classifyInstall(journey('a', ['project_detected', 2], ['preview_ready', 3], ['element_selected', 4], ['first_edit', 5], ['edit', 5]));

    expect(walk.visited).not.toContain(Step.Repeat);
  });
});

describe('buildFunnel', () => {
  const rows = [
    ...journey('a', ['project_detected', 2], ['preview_ready', 3], ['onboarding_step', 3], ['element_selected', 6]),
    ...journey('b', ['project_detected', 2], ['dev_server_failed', 4, { error_class: 'timeout' }]).map((entry) => ({ ...entry, editor: 'vscode', os: 'win32' })),
    ...journey('c', ['project_detected', 2], ['dev_server_failed', 5, { error_class: 'missing_module' }]),
    ...journey('d', ['framework_unsupported', 2, { error_class: 'no_script' }]),
    ...journey('e')
  ];

  const funnel = buildFunnel(rows, RANGE, NO_FILTERS);
  const count = (id: string) => funnel.nodes.find((node) => node.id === id)?.count;

  it('counts only installs whose install event is in range', () => {
    const outside = buildFunnel([...rows, row('z', 'install', at(0, '2026-11-20'))], RANGE, NO_FILTERS);

    expect(outside.total).toBe(5);
  });

  it('counts every node', () => {
    expect(funnel.total).toBe(5);
    expect(count(Step.Opened)).toBe(5);
    expect(count(Step.ProjectDetected)).toBe(3);
    expect(count(Step.DevServerFailed)).toBe(2);
    expect(count(Step.PreviewReady)).toBe(1);
    expect(count(nodeId(FunnelNode.Reason, Step.DevServerFailed, 'timeout'))).toBe(1);
    expect(count(nodeId(FunnelNode.Left, Step.Opened))).toBe(1);
  });

  it('places each node in its column and names it', () => {
    const view = (id: string) => funnel.nodes.find((node) => node.id === id);

    expect(view(Step.Install)).toMatchObject({ column: 0, label: 'Installed' });
    expect(view(Step.Opened)).toMatchObject({ column: 1, label: 'Opened' });
    expect(view(Step.DevServerFailed)).toMatchObject({ column: 3, label: 'Dev server failed' });
    expect(view(nodeId(FunnelNode.Reason, Step.DevServerFailed, 'timeout'))).toMatchObject({ column: 4, label: 'timeout' });
    expect(view(nodeId(FunnelNode.Left, Step.Opened))).toMatchObject({ column: 2, label: 'Left without error' });
  });

  it('conserves flow on every link out of a node', () => {
    for (const node of funnel.nodes) {
      const out = funnel.links.filter((link) => link.source === node.id).reduce((sum, link) => sum + link.value, 0);

      if (out > 0) {
        expect(out).toBe(node.count);
      }
    }
  });

  it('gives percentages of the previous step and of the total', () => {
    const detail = funnel.details[Step.ProjectDetected];

    expect(detail.ofPrevious).toBe(60);
    expect(detail.ofTotal).toBe(60);
  });

  it('takes the median time from the previous step', () => {
    expect(funnel.details[Step.ProjectDetected].medianMs).toBe(60_000);
  });

  it('ranks error classes of the installs at a node', () => {
    expect(funnel.details[Step.DevServerFailed].errors.map((entry) => entry.name).sort()).toEqual(['missing_module', 'timeout']);
  });

  it('splits installs by surface, os and framework', () => {
    const detail = funnel.details[Step.DevServerFailed];

    expect(detail.surfaces).toEqual(expect.arrayContaining([{ name: 'vscode', count: 1 }, { name: 'npx', count: 1 }]));
    expect(detail.systems).toEqual(expect.arrayContaining([{ name: 'win32', count: 1 }]));
    expect(detail.frameworks).toEqual([{ name: 'next', count: 2 }]);
  });

  it('lists the actions taken before the next step, leaving out funnel and noise events', () => {
    expect(funnel.details[Step.PreviewReady].actions).toEqual([{ event: 'onboarding_step', count: 1, installs: 1 }]);
  });

  it('filters by surface', () => {
    expect(buildFunnel(rows, RANGE, { ...NO_FILTERS, surface: 'vscode' }).total).toBe(1);
  });

  it('offers the values present for each filter, before filtering', () => {
    const filtered = buildFunnel(rows, RANGE, { ...NO_FILTERS, surface: 'vscode' });

    expect(filtered.options.surface).toEqual(['npx', 'vscode']);
    expect(filtered.options.os).toEqual(['darwin', 'win32']);
  });
});
