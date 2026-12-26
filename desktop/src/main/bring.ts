import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import type { ScaffoldPorts } from '../../../cli/lib/scaffold/scaffold';
import { BringKind, type BringAsk, type Brought } from '../../../inspect/src/webview/home/bring';
import type { OpenAnswer } from '../../../inspect/src/webview/home/home-bridge';
import type { Catalog } from '../../../packages/library/src/catalog';
import { cloneRepo, cloneTarget, type RunGit } from './clone';
import { CANCELLED, STACK_OF, freshScaffold } from './new-project/fresh-scaffold';

const DEFAULT_NAME = 'my-project';

export type BringDeps = {
  documents: string;
  git: RunGit;
  ports: (signal: AbortSignal) => ScaffoldPorts;
  catalog: () => Promise<Catalog>;
  open: (dir: string) => OpenAnswer | Promise<OpenAnswer>;
};

type Ask<Kind extends BringKind> = Extract<BringAsk, { kind: Kind }>;

const cloned = async ({ url, parent }: Ask<BringKind.Clone>, deps: BringDeps, onLine: (line: string) => void, signal: AbortSignal): Promise<Brought> => {
  const base = parent || deps.documents;
  const dir = cloneTarget(url, base);
  const existed = dir !== null && existsSync(dir);
  const answer = await cloneRepo(url, base, (args) => deps.git(args, signal, onLine), existsSync);
  if (!signal.aborted) {
    return answer;
  }
  dir && !existed && (await rm(dir, { recursive: true, force: true }));

  return { ok: false, reason: CANCELLED };
};

const templated = async ({ template, framework, name, parent }: Ask<BringKind.Template>, deps: BringDeps, onLine: (line: string) => void, signal: AbortSignal): Promise<Brought> =>
  freshScaffold({ parent: parent || deps.documents, stack: STACK_OF[framework], template, name: name.trim() || DEFAULT_NAME, catalog: await deps.catalog() }, deps.ports(signal), signal, (step, line) => onLine(line || step));

export async function bringProject(ask: BringAsk, deps: BringDeps, onLine: (line: string) => void, signal: AbortSignal): Promise<Brought> {
  try {
    const made = ask.kind === BringKind.Clone ? await cloned(ask, deps, onLine, signal) : await templated(ask, deps, onLine, signal);
    if (!made.ok) {
      return made;
    }
    const opened = await deps.open(made.dir);

    return opened.ok ? made : { ok: false, reason: `${made.dir}: ${opened.reason}` };
  } catch (error) {
    return { ok: false, reason: (error as Error).message };
  }
}
