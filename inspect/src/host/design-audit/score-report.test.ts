import { describe, expect, it } from 'vitest';
import { AuditState, DesignSeverity, type DesignAuditResult } from './design-audit';
import { scoreReportOf } from './score-report';

const result: DesignAuditResult = {
  state: AuditState.Ready,
  score: { score: 71, letter: 'C', desktop: 74, mobile: 68, categories: [{ id: 'typography', label: 'Typography', score: 80, mobile: 70, reason: 'ok' }] },
  findings: [
    { rule: 'score-typography', name: 'Loose leading', description: '', severity: DesignSeverity.Error, category: 'Typography', file: null, line: 0, selector: 'h1.title', snippet: '', measured: '1.4', why: 'Too loose.', fix: 'Use 1.05.' },
    { rule: 'gradient-text', name: 'Gradient text', description: 'Use solid colours.', severity: DesignSeverity.Warning, category: 'slop', file: 'src/Hero.svelte', line: 9, selector: null, snippet: '' }
  ]
};

describe('the design score as an agent reads it', () => {
  it('lists the overall score, both screens and each category', () => {
    const report = scoreReportOf(result, { by: 'Ada', route: '/pricing' }, {});

    expect(report).toMatchObject({ by: 'Ada', route: '/pricing', overall: 71, letter: 'C', desktop: 74, phone: 68 });
    expect(report.categories).toEqual([{ id: 'typography', label: 'Typography', desktop: 80, phone: 70, reason: 'ok' }]);
  });

  it('gives a finding its selector, measured value, why and fix, with the source the editor resolved', () => {
    const report = scoreReportOf(result, { by: 'Ada', route: '/' }, { 'h1.title': 'src/Hero.svelte:12:4' });

    expect(report.findings[0]).toEqual({ rule: 'score-typography', category: 'Typography', name: 'Loose leading', severity: 'error', selector: 'h1.title', source: 'src/Hero.svelte:12:4', measured: '1.4', why: 'Too loose.', fix: 'Use 1.05.' });
  });

  it('falls back to the file and line a finding already carries', () => {
    const report = scoreReportOf(result, { by: 'Ada', route: '/' }, {});

    expect(report.findings[1].source).toBe('src/Hero.svelte:9');
  });

  it('says why there is no score when the page could not be measured', () => {
    const report = scoreReportOf({ state: AuditState.Ready, findings: [], notice: 'needs Chrome' }, { by: 'Ada', route: '/' }, {});

    expect(report).toMatchObject({ overall: null, notice: 'needs Chrome', findings: [] });
  });
});
