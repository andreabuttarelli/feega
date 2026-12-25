import { describe, expect, it } from 'vitest';
import { marksOf } from './check-markers';
import { IssueKind, Severity, type CheckReport, type Issue } from './site-issues';

const SHARED = 'src/routes/+page.svelte:55:9';

const broken = (message: string): Issue => ({ kind: IssueKind.LinkBroken, severity: Severity.Error, message, src: SHARED, count: 1 });

describe('marks on the canvas', () => {
  it('never stacks two pins on the same source box', () => {
    const report = { boxes: { [SHARED]: { x: 0, y: 0, w: 10, h: 10 } } } as unknown as CheckReport;

    const marks = marksOf(report, [broken('Download'), broken('Pricing')]);

    expect(marks.pins.map((pin) => pin.issue.message)).toEqual(['Download']);
    expect(marks.loose.map((issue) => issue.message)).toEqual(['Pricing']);
  });
});
