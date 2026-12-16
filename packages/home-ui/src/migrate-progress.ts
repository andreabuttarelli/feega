import { SSIM_THRESHOLD } from '../../../cli/lib/figma-sites/verify';

export enum PageStatus {
  Done = 'done',
  Working = 'working'
}

export enum Fidelity {
  NearIdentical = 'near-identical',
  Differs = 'differs'
}

export type Page = { path: string; status: PageStatus };

export type MigrateModel = { pages: Page[]; percent: number; fidelity: { kind: Fidelity; lowest: number } | null };

const CAPTURED = /^captured (\S+) \((\d+) left\)$/;
const SIMILARITY = /^\s+\S+ at \d+: ([\d.]+) /;
const ASSETS_LINE = 'downloading assets';
const CRAWL_SHARE = 80;
const ASSETS_PERCENT = 85;
const START_LABEL = 'reading the site';

const pathOf = (target: string) => (target.startsWith('/') ? target : new URL(target).pathname);

const moreLabel = (left: number) => `${left} more page${left === 1 ? '' : 's'}`;

const fidelityOf = (lines: string[]): MigrateModel['fidelity'] => {
  const scores = lines.flatMap((line) => SIMILARITY.exec(line)?.[1] ?? []).map(Number);
  if (!scores.length) {
    return null;
  }
  const lowest = Math.min(...scores);

  return { kind: lowest >= SSIM_THRESHOLD ? Fidelity.NearIdentical : Fidelity.Differs, lowest };
};

export const migrateModel = (lines: string[]): MigrateModel => {
  const captured = lines.map((line) => CAPTURED.exec(line)).filter((match): match is RegExpExecArray => match !== null);
  const done: Page[] = captured.map((match) => ({ path: pathOf(match[1]), status: PageStatus.Done }));
  const left = captured.length ? Number(captured[captured.length - 1][2]) : 0;
  const downloading = lines.includes(ASSETS_LINE);
  const fidelity = fidelityOf(lines);

  if (downloading) {
    return { pages: [...done, { path: 'assets', status: PageStatus.Working }], percent: ASSETS_PERCENT, fidelity };
  }
  if (!captured.length) {
    return { pages: [{ path: START_LABEL, status: PageStatus.Working }], percent: 0, fidelity };
  }

  const percent = Math.round((done.length / (done.length + left)) * CRAWL_SHARE);
  const next: Page[] = left ? [{ path: moreLabel(left), status: PageStatus.Working }] : [];

  return { pages: [...done, ...next], percent, fidelity };
};
