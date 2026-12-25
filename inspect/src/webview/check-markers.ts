import { Severity, severityRank, worstFirst, worstOnTop, type Box, type CheckReport, type Issue } from './site-issues';

export type Pin = { n: number; issue: Issue; box: Box };

export type FrameMarks = { pins: Pin[]; loose: Issue[] };

export const issueKey = (issue: Issue): string => `${issue.kind}|${issue.message}|${issue.src}`;

export function marksOf(report: CheckReport, issues: Issue[]): FrameMarks {
  const boxes = report.boxes ?? {};
  const placeable = worstFirst(issues.filter((issue) => issue.src !== null && issue.src in boxes));
  const placed = placeable.filter((issue, index) => placeable.findIndex((other) => other.src === issue.src) === index);
  const loose = issues.filter((issue) => !placed.includes(issue));

  const pins = placed.map((issue, index) => ({ n: index + 1, issue, box: boxes[issue.src!] }));

  return { pins: worstOnTop(pins, (pin) => pin.issue.severity), loose };
}

export const toneOf = (severity: Severity): 'error' | 'warning' => (severityRank(severity) >= severityRank(Severity.Error) ? 'error' : 'warning');
