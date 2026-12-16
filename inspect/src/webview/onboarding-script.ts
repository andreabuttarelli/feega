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

export type Line = { id: string; text: string; items?: string[]; avatar?: string; progress?: string };

export type Plan = { name: string; count: number }[];

export type Script = { lines: Line[]; ending: Ending };

export type Rect = { left: number; top: number; width: number; height: number };

const INTRO = "Hi, I'm Designer.";
const LOOKING = "I'm looking at your project.";
const DESIGNER = 'designer';
const WHAT_FEEGA = 'Feega is an AI design team that works in your codebase. Every change is real code you approve.';
const WHO_I_AM = 'I look after layout, type, colour and mobile.';
const COLLEAGUES: Line[] = [
  { id: 'developer', avatar: 'developer', text: 'Developer fixes errors, speed and the design system.' },
  { id: 'seo-geo', avatar: 'seo-geo', text: 'SEO & GEO handles meta, schema and what AI reads.' },
  { id: 'growth', avatar: 'growth', text: 'Growth finds where visitors drop off.' }
];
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
  const id = 'greeting';
  const praise = COMPLIMENTS.flatMap((compliment) => compliment(facts) ?? []);
  if (praise.length === 0) {
    return { id, avatar: DESIGNER, text: `${INTRO} ${LOOKING}` };
  }

  return { id, avatar: DESIGNER, text: `${INTRO} ${praise.join(' ')}` };
}

const teamOf = ([first, ...rest]: Plan): string => `${first.name} is taking ${first.count}${rest.map(({ name, count }) => `, ${name} ${count}`).join('')}.`;

const introOf = (facts: Facts): Line[] => [greetingOf(facts), { id: 'what', avatar: DESIGNER, text: WHAT_FEEGA }, { id: 'who', avatar: DESIGNER, text: WHO_I_AM }, ...COLLEAGUES];

const NOTHING_YET = (pages: number) => `Still checking your ${plural(pages, 'page', 'pages')}. Nothing found yet.`;

function numbersOf(report: ProjectReport): string {
  if (report.complete) {
    return report.total === 0 ? `Done: ${plural(report.pages, 'page', 'pages')} checked, nothing to fix.` : `Done: ${plural(report.pages, 'page', 'pages')} checked, ${plural(report.total, 'thing', 'things')} to improve.`;
  }
  if (report.total === 0) {
    return `So far I checked ${report.checked} of ${plural(report.pages, 'page', 'pages')}. They look clean.`;
  }

  return `So far I checked ${report.checked} of ${plural(report.pages, 'page', 'pages')} and found ${plural(report.total, 'thing', 'things')} to improve.`;
}

function numbersLine(report: ProjectReport): Line {
  const items = [...new Set(report.top.map(({ page, issue }) => `${RULES[issue.kind].label} on ${page.route}`))];
  const progress = report.complete ? undefined : `checking ${report.checked} / ${report.pages}`;

  return { id: 'numbers', avatar: DESIGNER, text: numbersOf(report), ...(items.length > 0 && { items }), ...(progress && { progress }) };
}

const planLine = (plan: Plan): Line[] => (plan.length === 0 ? [] : [{ id: 'plan', avatar: DESIGNER, text: teamOf(plan) }]);

export function scriptOf({ facts, report, provider, hurried, plan = [] }: { facts: Facts; report: ProjectReport | null; provider: boolean; hurried: boolean; plan?: Plan }): Script {
  const intro = introOf(facts);
  if (report === null && !hurried) {
    return { lines: intro, ending: Ending.Scanning };
  }
  if (report === null) {
    return { lines: [...intro, { id: 'numbers', avatar: DESIGNER, text: NOTHING_YET(facts.pages) }, { id: 'next', avatar: DESIGNER, text: DESIGN_PASS }], ending: Ending.Clean };
  }
  const numbers = numbersLine(report);
  if (report.total === 0) {
    return { lines: [...intro, numbers, { id: 'next', avatar: DESIGNER, text: DESIGN_PASS }], ending: Ending.Clean };
  }
  if (!provider) {
    return { lines: [...intro, numbers, { id: 'next', avatar: DESIGNER, text: INSTALL_AGENT }], ending: Ending.NoProvider };
  }

  return { lines: [...intro, numbers, ...(report.complete ? planLine(plan) : [])], ending: Ending.Issues };
}

export function flipOf(from: Rect, to: Rect) {
  const centre = (rect: Rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  const start = centre(from);
  const end = centre(to);

  return { x: end.x - start.x, y: end.y - start.y, scaleX: to.width / from.width, scaleY: to.height / from.height };
}
