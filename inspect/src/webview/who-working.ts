export enum Doer {
  Feego = 'feego',
  Agent = 'agent',
  You = 'you',
  Outside = 'outside'
}

const FACELESS: Record<Doer, boolean> = {
  [Doer.Feego]: false,
  [Doer.Agent]: false,
  [Doer.You]: true,
  [Doer.Outside]: true
};

export const hasFace = (doer: Doer): boolean => !FACELESS[doer];

export type Mark = { worker: Doer; name: string; what: string; file: string; at: number };

export type Page = { route: string; file?: string; dynamic: boolean };

export type Touched = { file: string; at: number };

export type Folder = { key: string; label: string; route: string | null; title: string | null; doing: Mark | null };

export type Facts = { pages: Page[]; marks: Mark[]; seen: Touched[]; titles: Record<string, string>; now: number };

export const ACTIVE_MS = 120_000;
export const WORK_TICK_MS = 5_000;
export const WORK_LOG_CAP = 200;
export const WIDE_SETTLE_MS = 700;
export const EXPLAINED_MS = 6_000;
export const EMPTY_LINE = 'Ask Feego to change your app.';
export const AGENT_LABEL = 'Agent';
export const OUTSIDE_LABEL = 'changed outside Feega';

const HOME_LABEL = 'home';
const PARAM = /^\[.*\]$|^:/;
const ROOT_SEGMENTS = 2;

const dirOf = (file: string): string => file.split('/').slice(0, -1).join('/');

const unbracketed = (segment: string): string => segment.replace(/^\[+|\]+$/g, '').replace(/^:/, '');

export function labelOfRoute(route: string): string {
  const segments = route.split('/').filter(Boolean);
  const last = segments.at(-1);
  if (last === undefined) {
    return HOME_LABEL;
  }
  if (!PARAM.test(last) || segments.length === 1) {
    return unbracketed(last);
  }

  return `${unbracketed(segments.at(-2)!)}/${unbracketed(last)}`;
}

const labelOfDir = (dir: string): string => dir.split('/').slice(-ROOT_SEGMENTS).join('/') || '.';

export function unexplained(seen: Touched[], marks: Mark[]): Mark[] {
  return seen
    .filter((one) => !marks.some((mark) => mark.file === one.file && Math.abs(mark.at - one.at) <= EXPLAINED_MS))
    .map((one) => ({ worker: Doer.Outside, name: '', what: OUTSIDE_LABEL, file: one.file, at: one.at }));
}

const latest = (marks: Mark[]): Mark | null => marks.reduce<Mark | null>((best, mark) => (best === null || mark.at > best.at ? mark : best), null);

export function foldersOf({ pages, marks, seen, titles, now }: Facts): Folder[] {
  const all = [...marks, ...unexplained(seen, marks)].filter((mark) => now - mark.at <= ACTIVE_MS);
  const routed = pages.filter((page) => page.file).map((page) => ({ key: dirOf(page.file!), label: labelOfRoute(page.route), route: page.route, title: titles[page.route] ?? null }));
  const known = new Set(routed.map((row) => row.key));
  const extra = [...new Set(all.map((mark) => dirOf(mark.file)).filter((dir) => !known.has(dir)))].map((dir) => ({ key: dir, label: labelOfDir(dir), route: null, title: null }));
  const rows = [...routed, ...extra].map((row) => ({ ...row, doing: latest(all.filter((mark) => dirOf(mark.file) === row.key)) }));
  const byActivity = (a: Folder, b: Folder) => Number(b.doing !== null) - Number(a.doing !== null) || (b.doing?.at ?? 0) - (a.doing?.at ?? 0);

  return rows.sort(byActivity);
}
