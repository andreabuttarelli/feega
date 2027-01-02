import { cadenceText, modelText, GOAL_SIGNAL } from '../goals/goal-proposal';
import { CardKind, type FieldChange, type PageBox, type SwipeCard } from '../../../../packages/swipe-model/src';
import { routeOfFile } from '../page-route';
import { appName } from '../../goals/app-name';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import type { Pending } from '../ask-first/book';
import type { DesignFinding } from '../design-audit/design-audit';
import type { AgentFinding } from '../flow-record';
import type { Proposal } from '../proposals/proposal';
import type { ProposalShape } from '../proposals/overview';
import { Outcome } from '../routines/outcome';
import { GoalOp, TERM_LABELS, type GoalChange } from '../../goals/goals';
import { plainTitle } from './plain-title';
import type { Note } from './notes';
import { App, MessageState, type OutgoingMessage } from './outbox';
import type { RoutineRow } from '../routines/rows';

export enum Source {
  Proposal = 'proposal',
  Run = 'run',
  RunProblem = 'run-problem',
  Offer = 'offer',
  Flow = 'flow',
  Finding = 'finding',
  Routine = 'routine',
  Outbox = 'outbox',
  Note = 'note'
}

export const idOf = (source: Source, key: string): string => `${source}:${key}`;

export const sourceOf = (id: string): { source: Source; key: string } => {
  const at = id.indexOf(':');

  return { source: id.slice(0, at) as Source, key: id.slice(at + 1) };
};

const YES: Record<CardKind, string> = {
  [CardKind.PageChange]: 'Apply to the project',
  [CardKind.ContentChange]: 'Apply to the project',
  [CardKind.AgentWork]: 'Bring it into your code',
  [CardKind.Problem]: 'Ask the agent to fix it',
  [CardKind.Offer]: 'Yes, go ahead',
  [CardKind.Choice]: 'This one',
  [CardKind.Outside]: 'Send'
};

const FAILED_ROUTINE: Partial<Record<Outcome, string>> = {
  [Outcome.Failed]: 'did not finish',
  [Outcome.OverRuns]: 'stopped: too many runs today',
  [Outcome.OverTokens]: 'stopped: it used its budget'
};

const APP_NAMES: Record<App, string> = { [App.Gmail]: 'Gmail' };

const SIGNAL_WHY: Record<string, string> = { manual: 'You asked for it', 'data-health': 'The data has no view yet', [GOAL_SIGNAL]: 'About your project goals' };
const NOTICED = 'Your agent noticed this';

const FALLBACK_TITLE: Record<CardKind, string> = {
  [CardKind.PageChange]: 'A change to your page',
  [CardKind.ContentChange]: 'A change to your content',
  [CardKind.AgentWork]: 'Work your agent finished',
  [CardKind.Problem]: 'Something needs fixing',
  [CardKind.Offer]: 'Your agent has a question',
  [CardKind.Choice]: 'Pick one',
  [CardKind.Outside]: 'A message is ready'
};

const base = (id: string, kind: CardKind, agent: string, title: string, why: string, at: number, groupKey: string) => ({ id, kind, agent, title: plainTitle(title, FALLBACK_TITLE[kind]), why, at, groupKey, yesLabel: YES[kind] });

const briefOf = ({ brief }: Proposal) => (brief ? { brief } : {});

function goalFields(change: GoalChange, was = ''): FieldChange[] {
  const row = (label: string, after: string, before = '') => ({ label, before, after });
  const routine = change.routine;

  return [
    row('Goal', change.op === GoalOp.Close ? '' : (change.text ?? was), was),
    ...(change.term ? [row('Term', TERM_LABELS[change.term])] : []),
    ...(change.apps?.length ? [row('Apps you connect', change.apps.map(appName).join(', '))] : []),
    ...(change.view ? [row('View', change.view.id)] : []),
    ...(routine ? [row('Routine', `${routine.name}: ${routine.prompt}`), row('How often', cadenceText(routine)), row('Model', modelText(routine))] : [])
  ];
}

export function fromProposal(proposal: Proposal, shape?: ProposalShape): SwipeCard {
  const id = idOf(Source.Proposal, proposal.id);
  const at = Date.parse(proposal.at);
  const why = SIGNAL_WHY[proposal.signal.kind] ?? NOTICED;

  if (proposal.data) {
    const fields = proposal.data.goal ? goalFields(proposal.data.goal, proposal.data.was) : proposal.data.files.map((file) => ({ label: file.path, before: '', after: file.content }));

    return { ...base(id, CardKind.ContentChange, proposal.agent, proposal.line, why, at, proposal.data.view), preview: { kind: CardKind.ContentChange, entry: proposal.data.view, fields, ...briefOf(proposal) } };
  }

  return { ...base(id, CardKind.PageChange, proposal.agent, proposal.line, why, at, proposal.route), preview: { kind: CardKind.PageChange, route: proposal.route, routes: shape?.routes ?? [proposal.route], files: shape?.files ?? 0, ...briefOf(proposal) } };
}

const pagesOf = (files: string[]) => [...new Set(files.flatMap((file) => routeOfFile(file) ?? []))];

export function fromRun(run: RunView, at: number): SwipeCard | null {
  const id = idOf(Source.Run, run.id);
  const chat = run.chat ? { chat: run.chat } : {};
  const group = (key: string) => (run.chat ? `${key}:${run.chat}` : key);

  if (run.status === RunStatus.Review) {
    return { ...base(id, CardKind.AgentWork, run.agent, run.summary || run.prompt, 'You asked for it', at, group(run.agent)), ...chat, preview: { kind: CardKind.AgentWork, summary: run.summary, pages: pagesOf(run.files.map((file) => file.path)), files: run.files.length, checks: null, diffs: run.files.flatMap((file) => (file.diff ? [file.diff] : [])) } };
  }
  if (run.status === RunStatus.Conflict || run.status === RunStatus.Failed) {
    const broke = run.status === RunStatus.Conflict ? `It clashes with your changes in ${run.conflicts.join(', ')}` : (run.note ?? 'The work did not finish');

    return { ...base(idOf(Source.RunProblem, run.id), CardKind.Problem, run.agent, run.prompt, 'The work did not land', at, group(run.status)), ...chat, preview: { kind: CardKind.Problem, screen: run.branch, broke, fix: '' } };
  }

  return null;
}

export function fromOffer(offer: Pending): SwipeCard {
  const findings = offer.findings.map((finding) => finding.text);
  const chat = offer.chat ? { chat: offer.chat } : {};
  const group = `${offer.agent}:${offer.starter}${offer.chat ? `:${offer.chat}` : ''}`;

  return { ...base(idOf(Source.Offer, offer.id), CardKind.Offer, offer.agent, offer.text, NOTICED, offer.askedAt, group), ...chat, preview: { kind: CardKind.Offer, summary: offer.text, findings, routes: offer.findings.map((finding) => finding.route ?? '') } };
}

export function fromFlowFinding(flow: string, finding: AgentFinding, at: number, box: PageBox | null = null): SwipeCard {
  const screen = finding.route ?? flow;

  return { ...base(idOf(Source.Flow, `${flow}:${finding.step}:${finding.kind}`), CardKind.Problem, flow, finding.message, `Found walking through ${flow}`, at, finding.kind), preview: { kind: CardKind.Problem, screen, broke: finding.message, fix: finding.suggestion ?? '', ...(finding.route ? { route: finding.route } : {}), ...(box ? { box } : {}) } };
}

export function fromDesignFinding(finding: DesignFinding, agent: string, at: number): SwipeCard {
  const where = finding.file ? `${finding.file}:${finding.line}` : finding.category;

  return { ...base(idOf(Source.Finding, `${finding.rule}:${where}`), CardKind.Problem, agent, finding.name, `Found by the ${finding.category.toLowerCase()} check`, at, finding.rule), preview: { kind: CardKind.Problem, screen: where, broke: finding.description, fix: finding.fix ?? '' } };
}

export function fromFailedRoutine(row: RoutineRow): SwipeCard | null {
  const last = row.history[row.history.length - 1];
  const words = last ? FAILED_ROUTINE[last.outcome] : undefined;
  if (!last || !words) {
    return null;
  }

  return { ...base(idOf(Source.Routine, `${row.id}:${last.at}`), CardKind.Problem, row.agent, `${row.name} ${words}`, 'A routine you set up', Date.parse(last.at), `routine:${row.id}`), preview: { kind: CardKind.Problem, screen: row.name, broke: last.note ?? words, fix: '' } };
}

export function fromOutgoing(message: OutgoingMessage): SwipeCard | null {
  if (message.state !== MessageState.Prepared && message.state !== MessageState.Failed) {
    return null;
  }
  const app = APP_NAMES[message.app];
  const why = message.reason ? `It did not go out: ${message.reason}` : `${message.agent} wrote it, nothing is sent until you say yes`;

  return { ...base(idOf(Source.Outbox, message.id), CardKind.Outside, message.agent, message.title, why, message.at, message.id), yesLabel: `Send with ${app}`, preview: { kind: CardKind.Outside, app, to: message.to, subject: message.subject, body: message.body } };
}

export function fromNote(note: Note): SwipeCard {
  const id = idOf(Source.Note, note.id);

  return { ...base(id, CardKind.Offer, note.agent, note.title, '', note.at, id), chat: note.chat, yesLabel: note.answers[0], preview: { kind: CardKind.Offer, summary: note.title, findings: [], body: note.body, answers: note.answers } };
}
