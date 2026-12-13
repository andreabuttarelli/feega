import { describe, expect, it } from 'vitest';
import { DesignSeverity, type DesignFinding } from '../host/design-audit/design-audit';
import { ReviewStatus, type ReviewNote } from '../personas/reviews';
import { IssueKind, Severity, type Issue } from './site-issues';
import { Severity as Friction } from './swarm-scenario';
import { Origin, checkProblems, designProblems, flagsOf, personaProblems, problemPins, problemsAt } from './problem-pins';

const issue = (patch: Partial<Issue>): Issue => ({ kind: IssueKind.ElementOverflow, severity: Severity.Warning, message: 'sticks out', src: 'src/a.svelte:10:3', count: 1, ...patch });
const note = (patch: Partial<ReviewNote>): ReviewNote => ({ id: 'n', route: '/', persona: 'mia', text: 'x', severity: Friction.Friction, status: ReviewStatus.Open, at: 0, source: 'src/a.svelte:10:3', ...patch });
const finding = (patch: Partial<DesignFinding>): DesignFinding => ({ rule: 'gradient-text', name: 'Gradient text', description: 'Use solid colours.', severity: DesignSeverity.Warning, category: 'slop', file: 'src/a.svelte', line: 10, selector: null, snippet: '', ...patch });

describe('problemPins', () => {
  it('skips problems without a source, personas, and stacks those on one line', () => {
    const problems = [...checkProblems([issue({}), issue({ message: 'again' }), issue({ src: null, message: 'page' })]), ...personaProblems([note({})], '/')];
    expect(problemPins(problems).map((pin) => pin.stack)).toEqual([0, 1]);
  });
});

describe('designProblems', () => {
  it('locates a source finding by file and line', () => {
    expect(designProblems([finding({})], {})[0].src).toBe('src/a.svelte:10');
  });

  it('locates a browser finding through its resolved selector', () => {
    const [problem] = designProblems([finding({ file: null, line: 0, selector: 'p.sub' })], { 'p.sub': 'src/a.svelte:3:5' });
    expect(problem.src).toBe('src/a.svelte:3:5');
  });

  it('leaves an unresolved browser finding without a place', () => {
    expect(designProblems([finding({ file: null, line: 0, selector: 'p.sub' })], {})[0].src).toBeNull();
  });

  it('names Impeccable as the source and keeps the rule description', () => {
    expect(designProblems([finding({})], {})[0]).toMatchObject({ origin: Origin.Design, from: 'Impeccable', label: 'Gradient text', text: 'Use solid colours.' });
  });
});

describe('flagsOf', () => {
  it('keeps the worst severity per line, across origins', () => {
    const problems = [...checkProblems([issue({})]), ...personaProblems([note({ severity: Friction.Blocker })], '/')];
    expect(flagsOf(problems)).toEqual({ 'src/a.svelte:10': Severity.Error });
  });

  it('ignores resolved notes and other routes', () => {
    expect(flagsOf(personaProblems([note({ status: ReviewStatus.Resolved }), note({ route: '/x' })], '/'))).toEqual({});
  });
});

describe('problemsAt', () => {
  it('lists every origin on one line', () => {
    const problems = [...checkProblems([issue({})]), ...personaProblems([note({})], '/'), ...designProblems([finding({})], {})];
    expect(problemsAt({ file: 'src/a.svelte', line: 10 }, problems)).toHaveLength(3);
  });

  it('is empty on a line without problems', () => {
    expect(problemsAt({ file: 'src/a.svelte', line: 99 }, checkProblems([issue({})]))).toEqual([]);
  });
});
