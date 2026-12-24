import { describe, expect, it } from 'vitest';
import { AlertTone, alertsOf, gathered, sentenceOf } from './canvas-alerts';
import { IssueKind, Severity, type Issue } from './site-issues';
import { Size } from './sizes';

const issue = (kind: IssueKind, src: string | null = 'a:1:1'): Issue => ({ kind, severity: Severity.Warning, message: 'raw', src, count: 1 });
const pin = (kind: IssueKind, x: number, y: number) => ({ n: 1, issue: issue(kind, `${x}:${y}:1`), box: { x, y, w: 10, h: 10 } });

describe('alerts on the canvas', () => {
  it('puts what shares a spot under one mark, orange when one of them breaks', () => {
    const alerts = alertsOf({ pins: [pin(IssueKind.TapSmall, 100, 50), pin(IssueKind.ElementOverflow, 102, 51), pin(IssueKind.TapSmall, 400, 50)], loose: [] }, 390);

    expect(alerts.map((one) => [one.issues.length, one.tone])).toEqual([[2, AlertTone.Breaks], [1, AlertTone.Rest]]);
    expect(gathered(alerts, 390)).toHaveLength(1);
  });

  it('leaves out what nobody can see on the page', () => {
    expect(alertsOf({ pins: [], loose: [issue(IssueKind.Console, null)] }, 390)).toEqual([]);
  });

  it('names the device only when the fault belongs to it', () => {
    expect(sentenceOf(issue(IssueKind.ElementOverflow), Size.Phone)).toBe('this goes out of the screen on the phone');
    expect(sentenceOf(issue(IssueKind.LinkBroken), Size.Phone)).toBe('this link leads nowhere');
  });
});
