import { readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import type { ChangedFile, Finding } from '@feega/live-edit/turn-findings';
import { planLink } from '@feega/live-edit/unlinked-colours';
import { createVariant, overrideOf, overridesOf, writeOverride } from '../../../../packages/source-map/src/variants-store';
import { ProposalState, type Proposal } from './proposal';
import { listProposals, saveProposal } from './proposal-store';

export enum WriteRoute {
  Direct = 'direct',
  Propose = 'propose'
}

const BY_EXTENSION: Record<string, WriteRoute> = {
  '.svelte': WriteRoute.Propose,
  '.vue': WriteRoute.Propose,
  '.astro': WriteRoute.Propose,
  '.tsx': WriteRoute.Propose,
  '.jsx': WriteRoute.Propose,
  '.css': WriteRoute.Propose,
  '.scss': WriteRoute.Propose,
  '.html': WriteRoute.Propose
};

const CHAT_SIGNAL = 'chat-edit';

export const routeOf = (path: string): WriteRoute => BY_EXTENSION[extname(path)] ?? WriteRoute.Direct;

type Deps = {
  root: () => string;
  route: () => string;
  supported: () => boolean;
  newId: () => string;
  now: () => string;
};

type Turn = { proposal: string; files: Set<string> };

export type Proposed = { proposal: string; changes: ChangedFile[] };

export type Fixed = { ok: true } | { ok: false; reason: string };

const GONE = 'That proposal is gone.';

const lineOf = (files: Set<string>): string => (files.size === 1 ? `Edited ${basename([...files][0])}` : `Edited ${files.size} files`);

export function chatProposals(deps: Deps) {
  const turns = new Map<string, Turn>();

  async function open(chat: string, agent: string, path: string): Promise<Turn> {
    const id = deps.newId();
    const made = await createVariant(deps.root(), { name: `${agent} ${id}`, routes: [deps.route()] });
    const proposal: Proposal = {
      id,
      chat,
      agent,
      project: basename(deps.root()),
      route: deps.route(),
      line: lineOf(new Set([path])),
      variant: made.id,
      signal: { kind: CHAT_SIGNAL, fingerprint: made.id },
      state: ProposalState.Ready,
      at: deps.now()
    };
    await saveProposal(deps.root(), proposal);

    return { proposal: id, files: new Set() };
  }

  const proposalOf = async (id: string) => (await listProposals(deps.root())).find((p) => p.id === id);

  async function write(chat: string, agent: string, path: string, content: string): Promise<WriteRoute> {
    if (!deps.supported() || routeOf(path) === WriteRoute.Direct) {
      return WriteRoute.Direct;
    }
    const turn = turns.get(chat) ?? (await open(chat, agent, path));
    turns.set(chat, turn);
    turn.files.add(path);
    const current = await proposalOf(turn.proposal);
    if (!current) {
      return WriteRoute.Direct;
    }
    await writeOverride(deps.root(), current.variant, path, content);
    await saveProposal(deps.root(), { ...current, line: lineOf(turn.files) });

    return WriteRoute.Propose;
  }

  const FIRST_SENTENCE = /^[^.!?\n]+[.!?]?/;
  const MAX_SEES = 140;

  async function changesOf(turn: Turn, variant: string): Promise<ChangedFile[]> {
    return Promise.all([...turn.files].map(async (path) => ({ path, before: await readFile(join(deps.root(), path), 'utf8').catch(() => null), after: (await overrideOf(deps.root(), variant, path)) ?? '' })));
  }

  async function settle(chat: string, said = ''): Promise<Proposed | null> {
    const turn = turns.get(chat);
    turns.delete(chat);
    const current = turn && (await proposalOf(turn.proposal));
    if (!turn || !current) {
      return null;
    }
    const sees = FIRST_SENTENCE.exec(said.trim())?.[0].trim().slice(0, MAX_SEES);
    sees && (await saveProposal(deps.root(), { ...current, sees }));

    return { proposal: current.id, changes: await changesOf(turn, current.variant) };
  }

  async function resume(chat: string, id: string): Promise<void> {
    const current = await proposalOf(id);
    current && turns.set(chat, { proposal: id, files: new Set(await overridesOf(deps.root(), current.variant)) });
  }

  async function read(chat: string, path: string): Promise<string | null> {
    const turn = turns.get(chat);
    const current = turn && (await proposalOf(turn.proposal));

    return current ? overrideOf(deps.root(), current.variant, path) : null;
  }

  async function explain(id: string, findings: Finding[], why: string): Promise<void> {
    const current = await proposalOf(id);
    current && (await saveProposal(deps.root(), { ...current, check: findings.length ? { findings, why: why.trim() } : undefined }));
  }

  async function fix(id: string): Promise<Fixed> {
    const current = await proposalOf(id);
    if (!current?.check) {
      return { ok: false, reason: GONE };
    }
    const fixable = current.check.findings.flatMap(({ replacement, ...found }) => (replacement === null ? [] : [{ ...found, replacement }]));
    const planned = await planLink((path) => overrideOf(deps.root(), current.variant, path), fixable);
    if (!planned.ok) {
      return planned;
    }
    for (const change of planned.changes) {
      await writeOverride(deps.root(), current.variant, change.path, change.after);
    }
    await explain(id, current.check.findings.filter((found) => found.replacement === null), current.check.why);

    return { ok: true };
  }

  return { write, settle, resume, read, explain, fix };
}
