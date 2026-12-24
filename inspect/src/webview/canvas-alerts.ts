import { issueKey, type FrameMarks, type Pin } from './check-markers';
import { IssueKind, type Issue } from './site-issues';
import { Size } from './sizes';

export enum AlertTone {
  Breaks = 'breaks',
  Rest = 'rest'
}

export type Alert = { key: string; tone: AlertTone; x: number; y: number; issues: Issue[] };

const SPOT_PX = 24;

const SEEN_ON_PAGE: Partial<Record<IssueKind, { tone: AlertTone; line: string }>> = {
  [IssueKind.PageOverflow]: { tone: AlertTone.Breaks, line: 'the page scrolls sideways' },
  [IssueKind.ElementOverflow]: { tone: AlertTone.Breaks, line: 'this goes out of the screen' },
  [IssueKind.TextClipped]: { tone: AlertTone.Breaks, line: 'this text is cut off' },
  [IssueKind.LinkBroken]: { tone: AlertTone.Breaks, line: 'this link leads nowhere' },
  [IssueKind.Resource]: { tone: AlertTone.Breaks, line: 'a picture or file is missing' },
  [IssueKind.ViewportTied]: { tone: AlertTone.Breaks, line: 'this grows and shrinks with the height of the screen' },
  [IssueKind.LinkUnreachable]: { tone: AlertTone.Rest, line: 'this link did not answer' },
  [IssueKind.TitleLong]: { tone: AlertTone.Rest, line: 'this title is too long' },
  [IssueKind.PrimaryCrowd]: { tone: AlertTone.Rest, line: 'too many main buttons side by side' },
  [IssueKind.FontsMany]: { tone: AlertTone.Rest, line: 'this page uses too many fonts' },
  [IssueKind.SizesMany]: { tone: AlertTone.Rest, line: 'this page uses too many text sizes' },
  [IssueKind.CopySlop]: { tone: AlertTone.Rest, line: 'these words say little' },
  [IssueKind.ImageNoAlt]: { tone: AlertTone.Rest, line: 'this picture has no description' },
  [IssueKind.TapSmall]: { tone: AlertTone.Rest, line: 'this is too small for a finger' }
};

const ONLY_ON = new Set([IssueKind.PageOverflow, IssueKind.ElementOverflow, IssueKind.TextClipped, IssueKind.TapSmall]);

const DEVICE_WORD: Partial<Record<Size, string>> = { [Size.Phone]: 'on the phone', [Size.Tablet]: 'on the tablet' };

const shown = (issue: Issue): boolean => SEEN_ON_PAGE[issue.kind] !== undefined;

const toneOf = (issues: Issue[]): AlertTone => (issues.some((issue) => SEEN_ON_PAGE[issue.kind]?.tone === AlertTone.Breaks) ? AlertTone.Breaks : AlertTone.Rest);

export function sentenceOf(issue: Issue, size: Size): string {
  const line = SEEN_ON_PAGE[issue.kind]?.line ?? issue.message;
  const where = ONLY_ON.has(issue.kind) ? DEVICE_WORD[size] : undefined;

  return where ? `${line} ${where}` : line;
}

const spotOf = (pin: Pin): string => `${Math.round((pin.box.x + pin.box.w) / SPOT_PX)}:${Math.round(pin.box.y / SPOT_PX)}`;

export function alertsOf(marks: FrameMarks, width: number): Alert[] {
  const spots = new Map<string, Alert>();
  for (const pin of marks.pins.filter((one) => shown(one.issue))) {
    const key = spotOf(pin);
    const spot = spots.get(key) ?? { key, tone: AlertTone.Rest, x: Math.min(pin.box.x + pin.box.w, width), y: pin.box.y, issues: [] };
    spots.set(key, { ...spot, issues: [...spot.issues, pin.issue] });
  }
  const loose = marks.loose.filter(shown);
  loose.length > 0 && spots.set('page', { key: 'page', tone: AlertTone.Rest, x: width, y: 0, issues: loose });

  return [...spots.values()].map((alert) => ({ ...alert, tone: toneOf(alert.issues) }));
}

export function gathered(alerts: Alert[], width: number): Alert[] {
  const issues = alerts.flatMap((alert) => alert.issues);

  return issues.length === 0 ? [] : [{ key: 'all', tone: toneOf(issues), x: width, y: 0, issues }];
}

export const countOf = (marks: FrameMarks[]): number => new Set(marks.flatMap((one) => [...one.pins.map((pin) => pin.issue), ...one.loose].filter(shown).map(issueKey))).size;
