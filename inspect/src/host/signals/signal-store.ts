import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProposalRequest } from './gate';
import type { Baseline } from './signal';

export const SIGNALS_DIR = join('.feega', 'signals');
export const SIGNALS_FILE = join(SIGNALS_DIR, 'state.json');

const SELF_IGNORE = '*\n';

export type SignalState = { baseline: Baseline | null; requested: string[]; pending: ProposalRequest[] };

const EMPTY: SignalState = { baseline: null, requested: [], pending: [] };

export async function loadSignals(root: string): Promise<SignalState> {
  try {
    const raw = JSON.parse(await readFile(join(root, SIGNALS_FILE), 'utf8')) as Partial<SignalState>;

    return { baseline: raw.baseline ?? null, requested: raw.requested ?? [], pending: raw.pending ?? [] };
  } catch {
    return EMPTY;
  }
}

const isBlank = ({ baseline, requested, pending }: SignalState): boolean => !baseline?.head && !baseline?.routes.length && requested.length === 0 && pending.length === 0;

export async function ignoreSignals(root: string): Promise<void> {
  await mkdir(join(root, SIGNALS_DIR), { recursive: true });
  await writeFile(join(root, SIGNALS_DIR, '.gitignore'), SELF_IGNORE);
}

export async function saveSignals(root: string, state: SignalState): Promise<void> {
  const text = `${JSON.stringify(state, null, 2)}\n`;
  if (isBlank(state) && !existsSync(join(root, SIGNALS_DIR))) {
    return;
  }
  if ((await readFile(join(root, SIGNALS_FILE), 'utf8').catch(() => null)) === text) {
    return;
  }
  await ignoreSignals(root);
  await writeFile(join(root, SIGNALS_FILE), text);
}
