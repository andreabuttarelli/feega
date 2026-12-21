import { describe, expect, it } from 'vitest';
import { marksOf } from './check-markers';
import { IssueKind, Severity, type CheckReport, type Issue } from './site-issues';

const issue = (src: string | null, severity = Severity.Warning): Issue => ({ kind: IssueKind.TapSmall, severity, message: severity, src, count: 1 });
const report = (boxes: CheckReport['boxes']): CheckReport => ({ path: '/', viewport: { w: 390, h: 844 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [], boxes });

describe('marksOf', () => {
  it('pins the problems that have a box and lists the rest', () => {
    const marks = marksOf(report({ 'a.tsx:1:1': { x: 1, y: 2, w: 3, h: 4 } }), [issue('a.tsx:1:1'), issue('b.tsx:1:1'), issue(null)]);

    expect(marks.pins.map((pin) => pin.n)).toEqual([1]);
    expect(marks.loose).toHaveLength(2);
  });

  it('numbers the worst problem first and draws it on top of the others on the same element', () => {
    const marks = marksOf(report({ 'hero.svelte:1:1': { x: 0, y: 0, w: 9, h: 9 } }), [issue('hero.svelte:1:1', Severity.Warning), issue('hero.svelte:1:1', Severity.Error)]);
    const top = marks.pins[marks.pins.length - 1];

    expect(top).toMatchObject({ n: 1, issue: { severity: Severity.Error } });
  });
});
