import type { CanvasOpen } from './canvas-open';
import { Group, RULES, type Issue, type PageProblems } from './site-issues';
import { Size } from './sizes';

const onPhone = (issue: Issue) => RULES[issue.kind].group === Group.Mobile;

export function fixPrompt(page: PageProblems, file: string | null, issue: Issue): string {
  const where = file === null ? '' : ` (${file})`;

  return [
    `Fix a problem on the page ${page.route}${where}.`,
    `Problem: ${RULES[issue.kind].label}. ${issue.message}`,
    ...(issue.src === null ? [] : [`Where: ${issue.src}`]),
    ...(issue.count > 1 ? [`Seen ${issue.count} times.`] : []),
    ...(onPhone(issue) ? ['Seen on a phone screen.'] : []),
    'Find the cause in the code and fix it.'
  ].join('\n');
}

export function openOfIssue(page: PageProblems, issue: Issue): CanvasOpen {
  const open: CanvasOpen = { route: page.path, size: onPhone(issue) ? Size.Phone : Size.Desktop };

  return issue.src === null ? open : { ...open, select: issue.src };
}
