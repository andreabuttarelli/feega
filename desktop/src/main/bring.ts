import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { ScaffoldPorts } from '../../../cli/lib/scaffold/scaffold';
import { BringKind, Taken, type BringAsk, type Brought, type FirstMessage } from '../../../inspect/src/webview/home/bring';
import type { OpenAnswer } from '../../../inspect/src/webview/home/home-bridge';
import { answer as answerBoards } from '../../../packages/boards/src/files';
import type { Catalog } from '../../../packages/library/src/catalog';
import { cloneRepo, type RunGit } from './clone';
import { dropFirstRequest, writeFirstRequest } from '../../../inspect/src/host/first-request';
import { makeFolder } from './new-project/fresh-folder';
import { CANCELLED, STACK_OF, freshScaffold } from './new-project/fresh-scaffold';

const DEFAULT_NAME = 'my-project';
const NOT_A_REPOSITORY = 'that folder is not a repository';
const ALREADY_OPEN = 'that project is open already. write to it there.';
const GIT_DIR = '.git';

export type BringDeps = {
  documents: string;
  git: RunGit;
  ports: (signal: AbortSignal) => ScaffoldPorts;
  catalog: () => Promise<Catalog>;
  open: (dir: string) => OpenAnswer | Promise<OpenAnswer>;
  isOpen?: (dir: string) => boolean;
};

type Ask<Kind extends BringKind> = Extract<BringAsk, { kind: Kind }>;

const cloned = async ({ url, parent, taken = Taken.Open }: Ask<BringKind.Clone>, deps: BringDeps, onLine: (line: string) => void, signal: AbortSignal): Promise<Brought> => {
  const answer = await cloneRepo(url, parent || deps.documents, taken, (args) => deps.git(args, signal, onLine));

  return signal.aborted ? { ok: false, reason: CANCELLED } : answer;
};

const fresh = async ({ parent, first }: Ask<BringKind.Fresh>, deps: BringDeps): Promise<Brought> => ({ ok: true, dir: await makeFolder(parent || deps.documents, first.text) });

const designed = async ({ parent, name }: Ask<BringKind.Design>, deps: BringDeps): Promise<Brought> => {
  const dir = await makeFolder(parent || deps.documents, name);
  await answerBoards(dir, { op: 'create', title: name });

  return { ok: true, dir };
};

const local = ({ dir }: Ask<BringKind.Local>): Brought => (existsSync(join(dir, GIT_DIR)) ? { ok: true, dir } : { ok: false, reason: NOT_A_REPOSITORY });

const templated = async ({ template, framework, name, parent }: Ask<BringKind.Template>, deps: BringDeps, onLine: (line: string) => void, signal: AbortSignal): Promise<Brought> =>
  freshScaffold({ parent: parent || deps.documents, stack: STACK_OF[framework], template, name: name.trim() || DEFAULT_NAME, catalog: await deps.catalog() }, deps.ports(signal), signal, (step, line) => onLine(line || step));

const MAKE: { [Kind in BringKind]: (ask: Ask<Kind>, deps: BringDeps, onLine: (line: string) => void, signal: AbortSignal) => Brought | Promise<Brought> } = {
  [BringKind.Clone]: cloned,
  [BringKind.Template]: templated,
  [BringKind.Fresh]: fresh,
  [BringKind.Local]: local,
  [BringKind.Design]: designed
};

const FOLDER_IS_OURS: ReadonlySet<BringKind> = new Set([BringKind.Fresh, BringKind.Design]);

const firstOf = (ask: BringAsk): FirstMessage | null => ('first' in ask ? (ask.first ?? null) : null);

async function undo(ask: BringAsk, dir: string): Promise<void> {
  if (FOLDER_IS_OURS.has(ask.kind)) {
    await rm(dir, { recursive: true, force: true });

    return;
  }
  dropFirstRequest(dir);
}

export async function bringProject(ask: BringAsk, deps: BringDeps, onLine: (line: string) => void, signal: AbortSignal): Promise<Brought> {
  try {
    const made = await (MAKE[ask.kind] as (one: BringAsk, ...rest: [BringDeps, typeof onLine, AbortSignal]) => Promise<Brought>)(ask, deps, onLine, signal);
    if (!made.ok) {
      return made;
    }
    const first = firstOf(ask);
    if (first && deps.isOpen?.(made.dir)) {
      return { ok: false, reason: ALREADY_OPEN };
    }
    if (first) {
      writeFirstRequest(made.dir, { agent: first.agent, request: first.text, prompt: '', images: first.images, files: first.files });
    }
    const opened = await deps.open(made.dir);
    if (!opened.ok) {
      (first || FOLDER_IS_OURS.has(ask.kind)) && (await undo(ask, made.dir));

      return { ok: false, reason: `${made.dir}: ${opened.reason}` };
    }

    return made;
  } catch (error) {
    return { ok: false, reason: (error as Error).message };
  }
}
