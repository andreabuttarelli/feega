import { stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { loadFlows } from '../flow-files';
import type { Runner } from '../git-runner';
import { loadReadings } from './readings';
import type { Baseline, Facts } from './signal';

type Scanned = { routes: string[]; flowRoutes: string[] };

export type FactsMemo = { key: string | null; scanned: Scanned | null };

export const factsMemo = (): FactsMemo => ({ key: null, scanned: null });

export type FactsDeps = { root: string; routes: () => Promise<string[]>; git: Runner; now: () => number; memo?: FactsMemo };

const DESIGN_DOC = 'DESIGN.md';
const STYLE_GLOBS = ['*.css', '*.scss'];

const mtimeOf = (file: string): Promise<number | null> => stat(file).then((s) => s.mtimeMs, () => null);

async function newest(root: string, paths: string[]): Promise<number | null> {
  const times = (await Promise.all(paths.map((p) => mtimeOf(join(root, p))))).filter((t): t is number => t !== null);

  return times.length ? Math.max(...times) : null;
}

const linesOf = (out: Buffer): string[] => out.toString('utf8').split('\n').filter(Boolean);

const pathOf = (url: string): string => {
  try {
    return new URL(url, 'http://local').pathname;
  } catch {
    return url;
  }
};

async function scannedOf({ root, routes }: FactsDeps): Promise<Scanned> {
  const flows = await loadFlows(root);

  return { routes: await routes(), flowRoutes: flows.flatMap((f) => [f.flow.start, ...f.flow.steps.map((s) => s.url)]).map(pathOf) };
}

async function memoized(deps: FactsDeps, key: string | null): Promise<Scanned> {
  const { memo } = deps;
  if (!memo || key === null) {
    return scannedOf(deps);
  }
  if (memo.key === key && memo.scanned) {
    return memo.scanned;
  }
  const scanned = await scannedOf(deps);
  memo.key = key;
  memo.scanned = scanned;

  return scanned;
}

export async function projectFacts(deps: FactsDeps, baseline: Baseline | null): Promise<Facts> {
  const { root, git, now } = deps;
  const head = await git.run(root, ['rev-parse', 'HEAD']);
  const changed = await git.run(root, ['status', '--porcelain']);
  const styles = await git.run(root, ['ls-files', ...STYLE_GLOBS]);
  const scanned = await memoized(deps, head.code === 0 && changed.code === 0 ? `${head.out}\n${changed.out}` : null);
  const docAt = await mtimeOf(join(root, DESIGN_DOC));
  const codeAt = await newest(root, linesOf(styles.out));
  const readings = await loadReadings(root);

  return {
    project: basename(root),
    now: now(),
    baseline,
    head: head.code === 0 ? head.out.toString('utf8').trim() : null,
    routes: scanned.routes,
    flowRoutes: scanned.flowRoutes,
    lastEditAt: await newest(root, linesOf(changed.out).map((line) => line.slice(3))),
    flows: readings.flows?.value ?? [],
    failing: readings.failing?.value ?? [],
    scores: readings.scores?.value ?? [],
    design: docAt !== null && codeAt !== null ? { docAt, codeAt } : null,
    offSystem: readings.offSystem?.value ?? [],
    untracked: readings.untracked?.value ?? []
  };
}
