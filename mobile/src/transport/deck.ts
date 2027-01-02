import { CardKind, ProposalState, Verdict, type DirectionSet, type Proposal } from './types';

export type Wire = { kind: string; [key: string]: any };

type Row = Record<string, any>;

const TITLE_MAX = 90;
const CONTEXT_TITLE_MAX = 40;
const NEVER_WHERE_PHONE = 'phone';
const REVIEWABLE = ['review', 'conflict'];

const PROPOSAL_STATE: Record<string, ProposalState> = {
  ready: ProposalState.Ready,
  accepted: ProposalState.Accepted,
  discarded: ProposalState.Discarded,
  failed: ProposalState.Discarded
};

const firstLine = (text: string, max: number): string => {
  const line = text.split('\n').map((part) => part.trim()).find(Boolean) ?? '';

  return line.length <= max ? line : `${line.slice(0, max).trimEnd()}…`;
};

const staleNoteOf = (shape: Row | undefined): string | null => (shape?.stale?.length ? `${shape.stale.join(', ')} changed since this was made. Choose Another version, Tweak or Discard.` : null);

const atOf = (raw: unknown): number | undefined => {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }

  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);

    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
};

export function cardOfProposal(row: Row, shape: Row | undefined): Proposal {
  const at = atOf(row.at);

  return {
    id: row.id,
    kind: CardKind.Proposal,
    chat: row.chat ?? null,
    files: shape?.files ?? 0,
    added: shape?.added ?? null,
    removed: shape?.removed ?? null,
    agent: row.agent,
    title: row.line,
    route: row.route,
    summary: row.line,
    paths: [],
    pr: null,
    note: staleNoteOf(shape),
    state: PROPOSAL_STATE[row.state] ?? ProposalState.Ready,
    beforeUrl: '',
    afterUrl: '',
    project: row.project,
    ...(at ? { at } : {}),
    ...(row.brief ? { brief: row.brief } : {})
  };
}

const byTime = (a: Row, b: Row): number => String(a.at).localeCompare(String(b.at));

const titleOf = (rows: Row[]): string => (rows.length === 1 ? rows[0].line : `${rows.length} directions`);

export function directionSets(rows: Row[], shape: Record<string, Row>, chat: string): DirectionSet[] {
  const asks = new Map<string, Row[]>();
  rows
    .filter((row) => row.chat === chat)
    .sort(byTime)
    .forEach((row) => asks.set(row.ask ?? row.id, [...(asks.get(row.ask ?? row.id) ?? []), row]));

  return [...asks].map(([id, asked]) => ({ id, chat, title: titleOf(asked), directions: asked.map((row) => ({ ...cardOfProposal(row, shape[row.id]), name: row.name ?? row.line })) }));
}

export const reviewableRuns = (runs: Row[]): Row[] => runs.filter((run) => REVIEWABLE.includes(run.status));

const sumOf = (run: Row, side: 'added' | 'removed'): number | null => {
  const counted = run.files.filter((file: Row) => file.diff);

  return counted.length === 0 ? null : counted.reduce((sum: number, file: Row) => sum + file.diff[side], 0);
};

export function cardOfRun(run: Row): Proposal {
  const said = run.summary || run.prompt;
  const about = run.project ? `In ${run.project}. ${said}` : said;
  const at = atOf(run.updatedAt ?? run.at ?? run.createdAt);

  return {
    id: run.id,
    kind: CardKind.Run,
    chat: run.chat ?? null,
    files: run.files.length,
    added: sumOf(run, 'added'),
    removed: sumOf(run, 'removed'),
    agent: run.agent,
    title: firstLine(run.prompt || said, TITLE_MAX),
    route: '',
    summary: about,
    paths: run.files.map((file: Row) => file.path),
    pr: run.pr?.number ?? null,
    note: about,
    state: ProposalState.Ready,
    beforeUrl: '',
    afterUrl: '',
    project: '',
    ...(at ? { at } : {})
  };
}

export function cardOfNote(card: Row): Proposal {
  const body = card.preview?.body ?? '';

  return {
    id: card.id,
    kind: CardKind.Note,
    chat: card.chat ?? null,
    files: 0,
    added: null,
    removed: null,
    agent: card.agent,
    title: card.title,
    route: '',
    summary: body,
    paths: [],
    pr: null,
    note: body,
    state: ProposalState.Ready,
    beforeUrl: '',
    afterUrl: '',
    project: '',
    answers: card.preview?.answers ?? [],
    at: card.at
  };
}

const contextOf = (card: Proposal): string => {
  const lines = [`Proposal: ${firstLine(card.summary || card.title, CONTEXT_TITLE_MAX)}`, `agent: ${card.agent}`];
  card.route && lines.push(`route: ${card.route}`);
  card.paths.length > 0 && lines.push(`files: ${card.paths.join(', ')}`);
  card.summary && lines.push(`summary: ${card.summary}`);

  return lines.join('\n');
};

const chatOf = (card: Proposal): { chat?: string } => (card.chat ? { chat: card.chat } : {});

const sayAbout = (card: Proposal, text: string, context: string | null): Wire => ({ kind: 'ai-send', text, context, images: [], ...chatOf(card) });

type Settling = Exclude<CardKind, CardKind.Note>;

const SETTLE: Record<Settling, Record<Verdict.Accept | Verdict.Discard, string>> = {
  [CardKind.Proposal]: { [Verdict.Accept]: 'proposal-accept', [Verdict.Discard]: 'proposal-discard' },
  [CardKind.Run]: { [Verdict.Accept]: 'agent-run-approve', [Verdict.Discard]: 'agent-run-reject' }
};

const anotherText = (card: Proposal): string => (card.kind === CardKind.Run ? `Make another version of "${card.title}".` : `Make another version of "${card.title}" on ${card.route}.`);

export function messagesFor(card: Proposal, verdict: Verdict, say?: string): Wire[] {
  const settle = SETTLE[card.kind as Settling];
  if (verdict === Verdict.Accept || verdict === Verdict.Discard) {
    return [{ kind: settle[verdict], id: card.id }];
  }

  if (verdict === Verdict.Never) {
    const text = (say ?? card.title).trim();
    const save = text ? [{ kind: 'never-again-add', text, where: NEVER_WHERE_PHONE }] : [];

    return [...save, { kind: settle[Verdict.Discard], id: card.id }];
  }

  if (verdict === Verdict.Another) {
    return [sayAbout(card, anotherText(card), null)];
  }

  const text = say?.trim();
  if (!text) {
    return [];
  }

  const withdraw = card.kind === CardKind.Proposal && verdict === Verdict.Tweak ? [{ kind: 'proposal-discard', id: card.id }] : [];

  return [sayAbout(card, text, contextOf(card)), ...withdraw];
}
