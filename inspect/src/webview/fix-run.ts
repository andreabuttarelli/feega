import type { Source, TaskCard, TaskRow } from '../messages';
import type { FixRun } from './proactive';
import type { ReportItem } from './project-report';
import { fixPrompt } from './site-fix';
import { RULES } from './site-issues';

const FIX_ASK = 'Keep the change small. End with one sentence on why it helps a visitor.';

const POSITION = /^(.*):(\d+):(\d+)$/;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function sourceOf(text: string | null): Source | null {
  const found = text?.match(POSITION);

  return found ? { file: found[1], line: Number(found[2]), col: Number(found[3]) } : null;
}

function rowOf({ page, issue }: ReportItem): TaskRow {
  const at = sourceOf(issue.src);

  return { label: RULES[issue.kind].label, where: at ? `${at.file}:${at.line}` : page.route, at };
}

function placeOf(fixes: ReportItem[]): string {
  const routes = [...new Set(fixes.map(({ page }) => page.route))];

  return routes.length === 1 ? `on ${routes[0]}` : `across ${plural(routes.length, 'page', 'pages')}`;
}

export const taskOf = ({ fixes, queued }: FixRun): TaskCard => ({ title: `Fixing ${plural(fixes.length, 'problem', 'problems')} ${placeOf(fixes)}`, rows: fixes.map(rowOf), queued });

export function runPrompt({ fixes }: FixRun, fileOfRoute: (route: string) => string | null): string {
  const one = ({ page, issue }: ReportItem) => fixPrompt(page, fileOfRoute(page.route), issue);
  if (fixes.length === 1) {
    return `${one(fixes[0])}\n${FIX_ASK}`;
  }

  const numbered = fixes.map((fix, i) => `${i + 1}. ${one(fix)}`);

  return [`Fix these ${fixes.length} problems, one after the other.`, ...numbered, FIX_ASK].join('\n\n');
}
