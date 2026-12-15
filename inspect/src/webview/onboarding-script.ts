import type { ProjectReport } from './project-report';
import { RULES } from './site-issues';

export enum Ending {
  Scanning = 'scanning',
  Issues = 'issues',
  Clean = 'clean',
  NoProvider = 'no-provider'
}

export enum Phase {
  SignIn = 'sign-in',
  Chat = 'chat'
}

export enum Pace {
  Typed = 'typed',
  Instant = 'instant'
}

export type Facts = { framework: string | null; pages: number; fonts: string[]; colours: number };

export type Line = { text: string; items?: string[] };

export type Script = { lines: Line[]; ending: Ending };

export type Rect = { left: number; top: number; width: number; height: number };

const INTRO = "Hi, I'm Designer.";
const LOOKING = "I'm looking at your project.";
const TEAM = "We'll fix them with Developer, SEO & GEO and Growth. We look after your app and help it grow.";
const DESIGN_PASS = 'Want me to start with a design pass?';
const INSTALL_AGENT = 'To fix them I need a coding agent on this machine. Install one and I will start.';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const listOf = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

const COMPLIMENTS: ((facts: Facts) => string | null)[] = [
  ({ framework, pages }) => (framework && pages > 0 ? `A ${framework} project with ${plural(pages, 'page', 'pages')} is a solid base.` : null),
  ({ framework, pages }) => (framework && pages === 0 ? `A ${framework} project is a solid base.` : null),
  ({ framework, pages }) => (!framework && pages > 0 ? `${plural(pages, 'page', 'pages')} is a good start.` : null),
  ({ fonts }) => (fonts.length > 0 && fonts.length <= 2 ? `${listOf(fonts)} keeps the type consistent.` : null),
  ({ colours }) => (colours > 0 ? `${plural(colours, 'colour', 'colours')} defined as tokens keeps the palette consistent.` : null)
];

function greetingOf(facts: Facts): Line {
  const praise = COMPLIMENTS.flatMap((compliment) => compliment(facts) ?? []);
  if (praise.length === 0) {
    return { text: `${INTRO} ${LOOKING}` };
  }

  return { text: `${INTRO} ${praise.join(' ')}` };
}

function findingsOf(report: ProjectReport): Line[] {
  const items = [...new Set(report.top.map(({ page, issue }) => `${RULES[issue.kind].label} on ${page.route}`))];

  return [{ text: `Meanwhile I found ${plural(report.total, 'thing', 'things')} to improve.`, items }, { text: TEAM }];
}

export function scriptOf({ facts, report, provider }: { facts: Facts; report: ProjectReport | null; provider: boolean }): Script {
  const greeting = greetingOf(facts);
  if (report === null) {
    return { lines: [greeting], ending: Ending.Scanning };
  }
  if (report.total === 0) {
    return { lines: [greeting, { text: `I checked ${plural(report.pages, 'page', 'pages')} and found nothing to fix.` }, { text: DESIGN_PASS }], ending: Ending.Clean };
  }
  if (!provider) {
    return { lines: [greeting, ...findingsOf(report), { text: INSTALL_AGENT }], ending: Ending.NoProvider };
  }

  return { lines: [greeting, ...findingsOf(report)], ending: Ending.Issues };
}

export function flipOf(from: Rect, to: Rect) {
  const centre = (rect: Rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  const start = centre(from);
  const end = centre(to);

  return { x: end.x - start.x, y: end.y - start.y, scaleX: to.width / from.width, scaleY: to.height / from.height };
}
