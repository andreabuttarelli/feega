import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AuditState, DesignSeverity, type DesignFinding } from '../design-audit/design-audit';
import { loadReadings } from './readings';
import { recordAnalytics, recordAudit, recordReplay } from './record-sources';
import { FlowState } from './signal';

const rootOf = () => mkdtempSync(join(tmpdir(), 'record-'));

const finding = (severity: DesignSeverity): DesignFinding => ({ rule: 'r', name: 'n', description: 'd', severity, category: 'c', file: null, line: 0, selector: null, snippet: '' });

function withFlow(root: string) {
  mkdirSync(join(root, '.feega', 'flows'), { recursive: true });
  const flow = { name: 'Signup', slug: 'signup', start: '/signup', viewport: { w: 1, h: 1 }, steps: [{ url: '/signup', kind: 'click', label: 'Go', src: null, box: null, image: 'signup/1.webp' }] };
  writeFileSync(join(root, '.feega', 'flows', 'signup.json'), JSON.stringify(flow));
}

describe('record sources', () => {
  it('a failed replay records the flow as broken, a clean one as passed', async () => {
    const root = rootOf();
    withFlow(root);

    await recordReplay(root, 'signup', { failure: { index: 0, reason: 'no button' }, error: null }, 1);
    expect((await loadReadings(root)).flows?.value).toEqual([{ slug: 'signup', route: '/signup', state: FlowState.Broken }]);

    await recordReplay(root, 'signup', { failure: null, error: null }, 2);
    expect((await loadReadings(root)).flows?.value[0].state).toBe(FlowState.Passed);
  });

  it('a replay that could not run records nothing', async () => {
    const root = rootOf();
    withFlow(root);

    await recordReplay(root, 'signup', { failure: null, error: 'panel did not answer' }, 1);

    expect((await loadReadings(root)).flows).toBeUndefined();
  });

  it('an audit records its score and its error findings for the route', async () => {
    const root = rootOf();
    const score = { score: 71, letter: 'C', desktop: 71, mobile: 71, categories: [] };

    await recordAudit(root, 'http://localhost:3000/pricing?x=1', { state: AuditState.Ready, findings: [finding(DesignSeverity.Error), finding(DesignSeverity.Warning)], score }, 1);

    const readings = await loadReadings(root);

    expect(readings.scores?.value).toEqual([{ route: '/pricing', now: 71, before: null }]);
    expect(readings.failing?.value).toEqual([{ route: '/pricing', count: 1 }]);
  });

  it('analytics lists the routes with no pageview', async () => {
    const root = rootOf();

    await recordAnalytics(root, ['/', '/pricing'], async () => ({ results: [['/', 12]] }), 1);

    expect((await loadReadings(root)).untracked?.value).toEqual([{ route: '/pricing', action: 'pageview' }]);
  });

  it('analytics that fails stays not connected', async () => {
    const root = rootOf();

    await recordAnalytics(root, ['/'], async () => Promise.reject(new Error('no PostHog')), 1);

    expect((await loadReadings(root)).untracked).toBeUndefined();
  });
});
