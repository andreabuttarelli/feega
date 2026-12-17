import { describe, expect, it } from 'vitest';
import { marksOf } from './check-markers';
import { IssueKind, Severity, type CheckReport, type Issue } from './site-issues';

const issue = (src: string | null): Issue => ({ kind: IssueKind.TapSmall, severity: Severity.Warning, message: 'small', src, count: 1 });
const report = (boxes: CheckReport['boxes']): CheckReport => ({ path: '/', viewport: { w: 390, h: 844 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [], boxes });

describe('marksOf', () => {
  it('pins the problems that have a box and lists the rest', () => {
    const marks = marksOf(report({ 'a.tsx:1:1': { x: 1, y: 2, w: 3, h: 4 } }), [issue('a.tsx:1:1'), issue('b.tsx:1:1'), issue(null)]);

    expect(marks.pins.map((pin) => pin.n)).toEqual([1]);
    expect(marks.loose).toHaveLength(2);
  });
});
