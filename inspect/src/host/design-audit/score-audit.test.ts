import { describe, expect, it } from 'vitest';
import type { Grade } from '../../../../packages/site-grade/src/types';
import { AuditScope, AuditState, DesignSeverity, type DesignAudit, type DesignFinding } from './design-audit';
import { NO_BROWSER_NOTICE, NoBrowser, withScore } from './score-audit';

const impeccableFinding: DesignFinding = { rule: 'gradient-text', name: 'Gradient text', description: 'Use solid colours.', severity: DesignSeverity.Warning, category: 'slop', file: null, line: 0, selector: 'h1', snippet: '' };

const grade: Grade = {
  url: 'http://localhost:5173/',
  title: 'App',
  viewport: 1440,
  score: 71,
  letter: 'C',
  elements: 10,
  categories: [{ id: 'typography', label: 'Typography', weight: 9, score: 80, reason: 'ok', findings: [{ title: 'Loose leading', selector: 'h1.title', value: '1.4', why: 'Too loose.', fix: 'Use 1.05.', penalty: 9 }] }]
};

const impeccable = (state: AuditState, findings: DesignFinding[] = []): DesignAudit => ({ run: async () => ({ state, findings }) });

describe('the design audit with a score', () => {
  it('adds the score and its findings to the browser audit', async () => {
    const audit = withScore(impeccable(AuditState.Ready, [impeccableFinding]), async () => ({ desktop: grade, mobile: grade }));

    const result = await audit.run(AuditScope.Browser, 'http://localhost:5173/');

    expect(result.state).toBe(AuditState.Ready);
    expect(result.score?.score).toBe(71);
    expect(result.findings.map((one) => one.name)).toEqual(['Gradient text', 'Loose leading']);
  });

  it('keeps the score when Impeccable is not installed', async () => {
    const audit = withScore(impeccable(AuditState.Missing), async () => ({ desktop: grade, mobile: grade }));

    const result = await audit.run(AuditScope.Browser, 'http://localhost:5173/');

    expect(result.state).toBe(AuditState.Missing);
    expect(result.score?.letter).toBe('C');
    expect(result.findings).toHaveLength(1);
  });

  it('leaves the source audit alone and never grades it', async () => {
    let graded = false;
    const audit = withScore(impeccable(AuditState.Ready, [impeccableFinding]), async () => ((graded = true), { desktop: grade, mobile: grade }));

    const result = await audit.run(AuditScope.Source);

    expect(graded).toBe(false);
    expect(result.score).toBeUndefined();
  });

  it('keeps the plain audit and says why when the page cannot be graded', async () => {
    const audit = withScore(impeccable(AuditState.Ready, [impeccableFinding]), () => Promise.reject(new Error('page did not load')));

    const result = await audit.run(AuditScope.Browser, 'http://localhost:5173/');

    expect(result.score).toBeUndefined();
    expect(result.findings).toEqual([impeccableFinding]);
    expect(result.notice).toBe('The design score could not measure this page: page did not load');
  });

  it('asks for Chrome when there is none', async () => {
    const audit = withScore(impeccable(AuditState.Ready), () => Promise.reject(new NoBrowser()));

    const result = await audit.run(AuditScope.Browser, 'http://localhost:5173/');

    expect(result.notice).toBe(NO_BROWSER_NOTICE);
  });

  it('adds the phone score next to the desktop score', async () => {
    const phone: Grade = { ...grade, viewport: 390, score: 51, letter: 'F' };
    const audit = withScore(impeccable(AuditState.Ready), async () => ({ desktop: grade, mobile: phone }));

    const result = await audit.run(AuditScope.Browser, 'http://localhost:5173/');

    expect(result.score).toMatchObject({ desktop: 71, mobile: 51, score: 65 });
  });
});
