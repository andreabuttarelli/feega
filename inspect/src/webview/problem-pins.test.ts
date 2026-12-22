import { resolveKey } from './selector-match';
import { describe, expect, it } from 'vitest';
import { DesignSeverity, type DesignFinding } from '../host/design-audit/design-audit';
import { ReviewStatus, type ReviewNote } from '../personas/reviews';
import { IssueKind, Severity, type Issue } from './site-issues';
import { Severity as Friction } from './swarm-scenario';
import { Origin, driftIgnoredProblems, splitIgnored, type Problem, checkProblems, designProblems, flagsOf, personaProblems, problemPins, problemsAt, onPage, BadgeVisibility, Level, levelOf, LEVEL_SCORE } from './problem-pins';

const issue = (patch: Partial<Issue>): Issue => ({ kind: IssueKind.ElementOverflow, severity: Severity.Warning, message: 'sticks out', src: 'src/a.svelte:10:3', count: 1, ...patch });
const note = (patch: Partial<ReviewNote>): ReviewNote => ({ id: 'n', route: '/', persona: 'mia', text: 'x', severity: Friction.Friction, status: ReviewStatus.Open, at: 0, source: 'src/a.svelte:10:3', ...patch });
const finding = (patch: Partial<DesignFinding>): DesignFinding => ({ rule: 'gradient-text', name: 'Gradient text', description: 'Use solid colours.', severity: DesignSeverity.Warning, category: 'slop', file: 'src/a.svelte', line: 10, selector: null, snippet: '', ...patch });

describe('problemPins', () => {
  it('skips problems without a source and personas', () => {
    const problems = [...checkProblems([issue({}), issue({ src: null, message: 'page' })]), ...personaProblems([note({})], '/')];
    expect(problemPins(problems)).toHaveLength(1);
  });

  it('collapses the problems of one element into one pin, worst first', () => {
    const problems = checkProblems([issue({ severity: Severity.Warning }), issue({ message: 'again', severity: Severity.Error })]);
    const pins = problemPins(problems);
    expect(pins).toHaveLength(1);
    expect(pins[0].problems.map((one) => one.severity)).toEqual([Severity.Error, Severity.Warning]);
    expect(pins[0].severity).toBe(Severity.Error);
  });

  it('keeps one pin per element even when elements share a line', () => {
    const problems = checkProblems([issue({ src: 'src/a.svelte:2:23' }), issue({ message: 'other', src: 'src/a.svelte:2:64' })]);

    expect(problemPins(problems).map((pin) => pin.source.col)).toEqual([23, 64]);
  });

  it('keeps one pin per element', () => {
    const problems = checkProblems([issue({}), issue({ message: 'other', src: 'src/a.svelte:20:3' })]);
    expect(problemPins(problems)).toHaveLength(2);
  });
});

describe('designProblems', () => {
  it('locates a source finding by file and line', () => {
    expect(designProblems([finding({})], {})[0].src).toBe('src/a.svelte:10');
  });

  it('locates a browser finding through its resolved selector', () => {
    const [problem] = designProblems([finding({ file: null, line: 0, selector: 'p.sub' })], { [resolveKey('p.sub', '')]: ['src/a.svelte:3:5'] });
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

import { DriftScope } from '../messages';
import { buttonProblems, driftProblems, selectorsOf } from './problem-pins';

const drift = { excepted: 0, styles: [{ token: '--white', value: '#fff', occurrences: [{ file: 'src/a.svelte', line: 4, col: 3, literal: 'white', replacement: 'var(--white)', selector: '.lead' }, { file: 'src/a.svelte', line: 9, col: 3, literal: '#fff', replacement: 'var(--white)' }], excepted: [] }] };

describe('driftProblems', () => {
  it('places a rule occurrence through its resolved selector', () => {
    const [first] = driftProblems(DriftScope.Colour, drift, { [resolveKey('.lead')]: ['src/a.svelte:2:3'] });
    expect(first).toMatchObject({ origin: Origin.Drift, from: 'Design system', label: 'Unlinked colour', src: 'src/a.svelte:2:3' });
  });

  it('leaves a rule occurrence without a place until its selector resolves', () => {
    expect(driftProblems(DriftScope.Colour, drift, {})[0].src).toBeNull();
  });

  it('places an inline occurrence at its own position and keeps the link target', () => {
    const second = driftProblems(DriftScope.Colour, drift, {})[1];
    expect(second.src).toBe('src/a.svelte:9:3');
    expect(second.drift).toEqual({ scope: DriftScope.Colour, token: '--white', at: { file: 'src/a.svelte', line: 9, col: 3 } });
  });

  it('collects the selectors to resolve', () => {
    expect(selectorsOf(drift)).toEqual(['.lead']);
  });
});

describe('buttonProblems', () => {
  it('shows a detached button on its element', () => {
    const [one] = buttonProblems([{ file: 'src/a.svelte', line: 12, col: 3, tag: 'button', label: 'Buy now', variant: null, differences: [], context: '' }]);
    expect(one).toMatchObject({ label: 'Detached button', src: 'src/a.svelte:12:3' });
  });
});

import { placesOf, shown } from './problem-pins';

describe('places', () => {
  it('pins an element on every place, never just the first', () => {
    const [first] = driftProblems(DriftScope.Colour, drift, { [resolveKey('.lead')]: ['src/a.svelte:2:3', 'src/a.svelte:8:3'] });
    const pins = problemPins([first]);
    expect(pins.map((pin) => pin.source.line)).toEqual([2, 8]);
    expect(new Set(pins.map((pin) => pin.id)).size).toBe(2);
  });

  it('finds the problem from each of its elements', () => {
    const [first] = driftProblems(DriftScope.Colour, drift, { [resolveKey('.lead')]: ['src/a.svelte:2:3', 'src/a.svelte:8:3'] });
    expect(problemsAt({ file: 'src/a.svelte', line: 8 }, [first])).toHaveLength(1);
    expect(placesOf(first)).toHaveLength(2);
  });

  it('shows a problem on no element when the selector is ambiguous', () => {
    const [first] = driftProblems(DriftScope.Colour, drift, { [resolveKey('.lead')]: [] });
    expect(problemPins([first])).toEqual([]);
    expect(first.src).toBeNull();
  });
});

describe('shown', () => {
  it('skips a zero size rect', () => {
    expect(shown(null)).toBe(false);
    expect(shown(undefined)).toBe(false);
    expect(shown({ x: 0, y: 0, width: 0, height: 0 })).toBe(false);
    expect(shown({ x: 4, y: 4, width: 20, height: 10 })).toBe(true);
  });
});

describe('onPage', () => {
  const problems = [...checkProblems([issue({})]), ...designProblems([finding({})], {})];

  it('keeps the sources that are on', () => {
    expect(onPage(problems, [Origin.Check], BadgeVisibility.Shown).map((one) => one.origin)).toEqual([Origin.Check]);
  });

  it('shows nothing while all badges are hidden', () => {
    expect(onPage(problems, [Origin.Check, Origin.Design], BadgeVisibility.Hidden)).toEqual([]);
  });

  it('restores the per-source choice when shown again', () => {
    const sources = [Origin.Design];

    expect(onPage(problems, sources, BadgeVisibility.Hidden)).toEqual([]);
    expect(onPage(problems, sources, BadgeVisibility.Shown).map((one) => one.origin)).toEqual([Origin.Design]);
  });
});

describe('ignoring problems', () => {
  const entry = (problem: Problem) => ({ id: problem.id, text: problem.text });

  it('hides an ignored problem and hands it back flagged', () => {
    const [first, second] = checkProblems([issue({ message: 'one' }), issue({ message: 'two' })]);
    const { live, ignored } = splitIgnored([first, second], [entry(first)]);

    expect(live.map((one) => one.text)).toEqual(['two']);
    expect(ignored).toEqual([{ ...first, ignored: true }]);
  });

  it('lets a problem back when it is restored', () => {
    const [first] = checkProblems([issue({})]);

    expect(splitIgnored([first], []).live).toEqual([first]);
  });

  it('turns the excepted colours into ignored problems that restore through the exception path', () => {
    const place = { file: 'src/a.svelte', line: 2, col: 3, literal: 'white', replacement: 'var(--white)' };
    const view = { styles: [{ token: '--white', value: '#fff', occurrences: [], excepted: [place] }], excepted: 1 };
    const [one] = driftIgnoredProblems(DriftScope.Colour, view);

    expect(one).toMatchObject({ ignored: true, origin: Origin.Drift, drift: { scope: DriftScope.Colour, token: '--white', at: { file: 'src/a.svelte', line: 2, col: 3 } } });
  });
});

describe('levelOf', () => {
  it('reads the level of a rule from the table', () => {
    const drift = { id: 'd', origin: Origin.Drift, severity: Severity.Warning, from: 'Design system', label: 'Unlinked colour', text: 't', src: null } as Problem;

    expect(levelOf(drift)).toBe(Level.Low);
  });

  it('falls back to the severity for a rule the table does not name', () => {
    const base = { id: 'c', origin: Origin.Check, from: 'Checks', label: 'Broken link', text: 't', src: null } as const;

    expect([Severity.Error, Severity.Warning, Severity.Info].map((severity) => levelOf({ ...base, severity }))).toEqual([Level.High, Level.Medium, Level.Low]);
  });

  it('scores High above Medium above Low', () => {
    expect([LEVEL_SCORE[Level.High], LEVEL_SCORE[Level.Medium], LEVEL_SCORE[Level.Low]]).toEqual([3, 2, 1]);
  });
});
