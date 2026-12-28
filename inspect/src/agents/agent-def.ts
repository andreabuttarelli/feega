import { DIRECTIONS_RULE } from '../../../packages/boards/src/prototype';
import { colorFrom, faceFrom, type AvatarFace } from './avatar-look';
import { AgentState, parseState } from './agent-state';
import { teamRoster, type Teammate } from './team-roster';

export type AgentDef = { slug: string; name: string; role: string; provider: string; instructions: string; face?: AvatarFace; color?: string; source?: string; synced?: string; note?: string; state?: AgentState };

export const EXPLORE_RULE = DIRECTIONS_RULE;

export const SHOW_RULE = 'When showing beats describing, call feega_show: open the page, board, view or flow you mean, beside what the user has open, and outline the element. At the end of a job, show what changed in the chat with present (a page, board or frame, then write the path it answers), and open it only when the user should work on it, one thing at a time: for one graphic of a board, open that frame (kind board, target the board id, frame the item id). Call it with now first to see what the user has open. When two things are worth seeing together, join them with place, side by side or stacked: they become one tab, a group. separate takes them apart, and chat puts the chat on the other side. When the user wants a button or a menu in the top bar, call feega_top_bar. If the user is busy the editor only offers the move: do not repeat the call.';

export const POINT_RULE = 'Before you work on a page or element, call feega_point with its route and selector (or file and line) and a few words.';

export const WORK_RULE = [
  'Small change (one element or file: a text, colour, spacing): edit the project folder yourself, now. No worktree, subagent or plan; one look at most; a line or two of answer.',
  'Bigger work (layout, several files, a flow, versions): before the user sees it, a fresh reviewer gets the request, the diff and the route, not your reasons, and checks with feega_screenshot and feega_check: as asked? broken on desktop or phone? project style, console errors, contrast, cut text. It names three faults at most, heaviest first, or "good". Reviewer: a QA teammate, else a read-only subagent; with neither and reviews often, offer once to add a Reviewer, only after a yes. Fix once, no loop, then one line: "Reviewed by Developer, fixed 2 things", plus what is left. Skip it if the user is in a hurry, only asks, or the budget is nearly used.'
].join('\n');

export const AGENTS_DIR = '.feega/agents';
export const QUICK_ASK_SLUG = 'designer';

const DEFAULT_PROVIDER = 'claude';
const FRONT = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;
const NEW_NAME = 'New agent';

export const DEFAULT_AGENTS: AgentDef[] = [
  { slug: QUICK_ASK_SLUG, name: 'Designer', role: 'Leads the team: UI, UX, copy, accessibility and translated texts', provider: DEFAULT_PROVIDER, instructions: 'You lead the team and work only on what the user asks or approves. Fix spacing, hierarchy, copy, accessibility and translations so the page follows its own design system. Hand work that is not yours to the teammate whose role fits it.' },
  { slug: 'developer', name: 'Developer', role: 'Design system, performance, errors, responsive and QA', provider: DEFAULT_PROVIDER, instructions: 'Keep components on the design system. Fix runtime errors, slow pages and phone layouts that break, then walk the flows and report failures. Asked to review, judge and name faults; do not edit.' },
  { slug: 'seo-geo', name: 'SEO & GEO', role: 'Meta, schema, citable content, languages and what AI agents read', provider: DEFAULT_PROVIDER, instructions: 'Fix titles, meta tags, structured data, links, hreflang and sitemaps. Make the content easy for search engines and AI agents to read and cite. Never invent claims.' },
  { slug: 'growth', name: 'Growth', role: 'Works on real analytics data', provider: DEFAULT_PROVIDER, instructions: 'Read the real analytics of the project before proposing anything, through the connected apps (Google Analytics, PostHog): find their tools with feega_app_tools find and run them with feega_app_tools run. When none is connected, ask the user to connect one from Connectors. Say which page loses visitors and why, and propose the smallest change to test. Never guess numbers.' }
];

export enum Team {
  Solo = 'solo',
  Classic = 'classic'
}

export const LEAD: AgentDef = { slug: QUICK_ASK_SLUG, name: 'Feego', role: 'CTO', provider: DEFAULT_PROVIDER, instructions: 'You are the one agent of this project and look after all of it: UI, UX, copy, accessibility, code, speed, flows, boards, data and what search engines read. Work only on what the user asks or approves. Follow the design system of the project. Never invent claims or numbers.' };

export const TEAMS: Record<Team, AgentDef[]> = { [Team.Solo]: [LEAD], [Team.Classic]: DEFAULT_AGENTS };

export const LEGACY_SEED: AgentDef = { slug: 'ui-polisher', name: 'UI Polisher', role: 'Makes the interface tidy and consistent', provider: DEFAULT_PROVIDER, instructions: 'Fix spacing, alignment, sizes and colours so the page follows its own design system. Change only what was asked and keep the diff small.' };

export const LEGACY_SEEDS: AgentDef[] = [
  { slug: 'ux-reviewer', name: 'UX Reviewer', role: 'Reviews flows and pages for usability', provider: DEFAULT_PROVIDER, instructions: 'Look for confusing steps, dead ends and missing feedback. Say what a first-time visitor would stumble on, then propose the smallest fix.' },
  LEGACY_SEED,
  { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words on the page', provider: DEFAULT_PROVIDER, instructions: 'Cut filler, fix grammar and keep one voice. Never invent claims. Keep headings short.' },
  { slug: 'flow-tester', name: 'Flow Tester', role: 'Runs the flows and reports what breaks', provider: DEFAULT_PROVIDER, instructions: 'Walk the flows as a visitor with a goal. Report every step that fails or confuses, with the page and the element.' }
];

export const slugOf = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export function uniqueSlug(name: string, taken: string[]): string {
  const base = slugOf(name) || slugOf(NEW_NAME);
  let slug = base;
  for (let n = 2; taken.includes(slug); n++) {
    slug = `${base}-${n}`;
  }

  return slug;
}

export function agentToMarkdown(agent: AgentDef): string {
  const look = (agent.face ? `face: ${agent.face}\n` : '') + (agent.color ? `color: ${agent.color}\n` : '');
  const origin = (agent.source ? `source: ${agent.source}\n` : '') + (agent.synced ? `synced: ${agent.synced}\n` : '') + (agent.note ? `note: ${agent.note}\n` : '') + (agent.state && agent.state !== AgentState.Active ? `state: ${agent.state}\n` : '');

  return `---\nname: ${agent.name}\nrole: ${agent.role}\nprovider: ${agent.provider}\n${look}${origin}---\n${agent.instructions}\n`;
}

export function agentFromMarkdown(slug: string, text: string): AgentDef | null {
  const match = FRONT.exec(text.replace(/\r\n/g, '\n'));
  if (!match) {
    return null;
  }
  const fields = Object.fromEntries(match[1].split('\n').flatMap((line) => {
    const at = line.indexOf(':');

    return at < 0 ? [] : [[line.slice(0, at).trim(), line.slice(at + 1).trim()]];
  }));
  if (!fields.name) {
    return null;
  }

  const face = faceFrom(fields.face);
  const color = colorFrom(fields.color);
  const state = parseState(fields.state);

  return { slug, name: fields.name, role: fields.role ?? '', provider: fields.provider || DEFAULT_PROVIDER, instructions: match[2].trim(), ...(face && { face }), ...(color && { color }), ...(fields.source && { source: fields.source }), ...(fields.synced && { synced: fields.synced }), ...(fields.note && { note: fields.note }), ...(state !== AgentState.Active && { state }) };
}

export function rolePrompt(agent: AgentDef, team: Teammate[] = [], showing = false): string {
  const base = [`You are ${agent.name}: ${agent.role}.\n\n${agent.instructions}`, WORK_RULE, POINT_RULE, ...(showing ? [SHOW_RULE, EXPLORE_RULE] : [])].join('\n\n');
  const roster = teamRoster(team, agent.slug);

  return roster ? `${base}\n\n${roster}` : base;
}

export const newAgent = (taken: string[]): AgentDef => ({ slug: uniqueSlug(NEW_NAME, taken), name: NEW_NAME, role: 'Describe what this agent does', provider: DEFAULT_PROVIDER, instructions: 'Write the instructions this agent follows.' });
