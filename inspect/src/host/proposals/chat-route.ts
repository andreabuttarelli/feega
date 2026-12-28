import { basename, extname } from 'node:path';
import { createVariant, writeOverride } from '../../../../packages/source-map/src/variants-store';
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

  async function write(chat: string, agent: string, path: string, content: string): Promise<WriteRoute> {
    if (!deps.supported() || routeOf(path) === WriteRoute.Direct) {
      return WriteRoute.Direct;
    }
    const turn = turns.get(chat) ?? (await open(chat, agent, path));
    turns.set(chat, turn);
    turn.files.add(path);
    const current = (await listProposals(deps.root())).find((p) => p.id === turn.proposal);
    if (!current) {
      return WriteRoute.Direct;
    }
    await writeOverride(deps.root(), current.variant, path, content);
    await saveProposal(deps.root(), { ...current, line: lineOf(turn.files) });

    return WriteRoute.Propose;
  }

  const FIRST_SENTENCE = /^[^.!?\n]+[.!?]?/;
  const MAX_SEES = 140;

  async function settle(chat: string, said = ''): Promise<boolean> {
    const turn = turns.get(chat);
    turns.delete(chat);
    const sees = FIRST_SENTENCE.exec(said.trim())?.[0].trim().slice(0, MAX_SEES);
    const current = turn && sees ? (await listProposals(deps.root())).find((p) => p.id === turn.proposal) : undefined;
    current && (await saveProposal(deps.root(), { ...current, sees }));

    return turn !== undefined;
  }

  return { write, settle };
}
