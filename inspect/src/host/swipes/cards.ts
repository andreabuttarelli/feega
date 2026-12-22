import { CardKind, type SwipeCard } from '../../../../packages/swipe-model/src';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import type { Pending } from '../ask-first/book';
import type { ChangedField } from '../content/content-state';
import type { DesignFinding } from '../design-audit/design-audit';
import type { AgentFinding } from '../flow-record';
import type { Proposal } from '../proposals/proposal';
import type { ProposalShape } from '../proposals/overview';
import { Outcome } from '../routines/outcome';
import { App, MessageState, type OutgoingMessage } from './outbox';
import type { RoutineRow } from '../routines/rows';

export enum Source {
  Proposal = 'proposal',
  Run = 'run',
  Offer = 'offer',
  Content = 'content',
  Flow = 'flow',
  Finding = 'finding',
  Routine = 'routine',
  Outbox = 'outbox'
}

export const idOf = (source: Source, key: string): string => `${source}:${key}`;

export const sourceOf = (id: string): { source: Source; key: string } => {
  const at = id.indexOf(':');

  return { source: id.slice(0, at) as Source, key: id.slice(at + 1) };
};

const YES: Record<CardKind, string> = {
  [CardKind.PageChange]: 'Put it live in the code',
  [CardKind.ContentChange]: 'Put it live in the code',
  [CardKind.AgentWork]: 'Bring it into your code',
  [CardKind.Problem]: 'Ask the agent to fix it',
  [CardKind.Offer]: 'Yes, go ahead',
  [CardKind.Outside]: 'Send'
};

const FAILED_ROUTINE: Partial<Record<Outcome, string>> = {
  [Outcome.Failed]: 'did not finish',
  [Outcome.OverRuns]: 'stopped: too many runs today',
  [Outcome.OverTokens]: 'stopped: it used its budget'
};

const APP_NAMES: Record<App, string> = { [App.Gmail]: 'Gmail' };

const SIGNAL_WHY: Record<string, string> = { manual: 'You asked for it', 'data-health': 'The data has no view yet' };
const NOTICED = 'Your agent noticed this';

const base = (id: string, kind: CardKind, agent: string, title: string, why: string, at: number, groupKey: string) => ({ id, kind, agent, title, why, at, groupKey, yesLabel: YES[kind] });

export function fromProposal(proposal: Proposal, shape?: ProposalShape): SwipeCard {
  const id = idOf(Source.Proposal, proposal.id);
  const at = Date.parse(proposal.at);
  const why = SIGNAL_WHY[proposal.signal.kind] ?? NOTICED;

  if (proposal.data) {
    const fields = proposal.data.files.map((file) => ({ label: file.path, before: '', after: file.content }));

    return { ...base(id, CardKind.ContentChange, proposal.agent, proposal.line, why, at, proposal.data.view), preview: { kind: CardKind.ContentChange, entry: proposal.data.view, fields } };
  }

  return { ...base(id, CardKind.PageChange, proposal.agent, proposal.line, why, at, proposal.route), preview: { kind: CardKind.PageChange, route: proposal.route, routes: shape?.routes ?? [proposal.route], files: shape?.files ?? 0 } };
}

export function fromRun(run: RunView, at: number): SwipeCard | null {
  const id = idOf(Source.Run, run.id);

  if (run.status === RunStatus.Review) {
    return { ...base(id, CardKind.AgentWork, run.agent, run.summary || run.prompt, 'You asked for it', at, run.agent), preview: { kind: CardKind.AgentWork, summary: run.summary, pages: [], files: run.files.length, checks: null } };
  }
  if (run.status === RunStatus.Conflict || run.status === RunStatus.Failed) {
    const broke = run.status === RunStatus.Conflict ? `It clashes with your changes in ${run.conflicts.join(', ')}` : (run.note ?? 'The work did not finish');

    return { ...base(id, CardKind.Problem, run.agent, run.prompt, 'The work did not land', at, run.status), preview: { kind: CardKind.Problem, screen: run.branch, broke, fix: '' } };
  }

  return null;
}

export function fromOffer(offer: Pending): SwipeCard {
  const findings = offer.findings.map((finding) => finding.text);

  return { ...base(idOf(Source.Offer, offer.id), CardKind.Offer, offer.agent, offer.text, NOTICED, offer.askedAt, `${offer.agent}:${offer.starter}`), preview: { kind: CardKind.Offer, summary: offer.text, findings } };
}

export function fromGated(changed: ChangedField[], agent: string, at: number): SwipeCard | null {
  if (changed.length === 0) {
    return null;
  }
  const fields = changed.map((field) => ({ label: field.label, before: field.was, after: field.now }));
  const title = changed.length === 1 ? `Change "${changed[0].label}"` : `Change ${changed.length} fields`;

  return { ...base(idOf(Source.Content, changed.map((field) => field.id).join(',')), CardKind.ContentChange, agent, title, 'It waits for your approval before it goes live', at, 'gated'), preview: { kind: CardKind.ContentChange, entry: changed[0].group, fields } };
}

export function fromFlowFinding(flow: string, finding: AgentFinding, at: number): SwipeCard {
  const screen = finding.route ?? flow;

  return { ...base(idOf(Source.Flow, `${flow}:${finding.step}:${finding.kind}`), CardKind.Problem, flow, finding.message, `Found walking through ${flow}`, at, finding.kind), preview: { kind: CardKind.Problem, screen, broke: finding.message, fix: finding.suggestion ?? '' } };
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

  return { ...base(idOf(Source.Outbox, message.id), CardKind.Outside, message.agent, message.subject, why, message.at, message.id), yesLabel: `Send with ${app}`, preview: { kind: CardKind.Outside, app, to: message.to, subject: message.subject, body: message.body } };
}
