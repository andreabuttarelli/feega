import { ProposalState, type DataProposal, type Proposal, type ProposedFile } from '../proposals/proposal';

export enum Finding {
  NoView = 'no-view',
  Broken = 'broken',
  Failing = 'failing',
  Empty = 'empty',
  Stale = 'stale',
  Slow = 'slow'
}

export const SLOW_MS = 5_000;
export const STALE_MS = 30 * 24 * 3600_000;
export const DATA_AGENT = 'data';
export const DATA_SIGNAL = 'data-health';

const VIEWS = '.feega/views';
const NOT_ID = /[^A-Za-z0-9]+/g;
const MOST_NEW_VIEWS = 3;

export type ViewHealth = { id: string; title: string; problem?: string; error?: string; rows: number | null; ms: number; ageMs: number | null };

export type Candidate = { path: string; format: 'json' | 'csv' | 'markdown' };

type Found = { finding: Finding; view: string; line: string; files: ProposedFile[] };

const VIEW_RULES: Record<Exclude<Finding, Finding.NoView>, (h: ViewHealth) => string | null> = {
  [Finding.Broken]: (h) => (h.problem ? `${h.title} cannot load: ${h.problem}` : null),
  [Finding.Failing]: (h) => (h.error ? `${h.title} fails: ${h.error}` : null),
  [Finding.Empty]: (h) => (h.rows === 0 ? `${h.title} has no rows` : null),
  [Finding.Stale]: (h) => (h.ageMs !== null && h.ageMs >= STALE_MS ? `${h.title} has not changed in a month` : null),
  [Finding.Slow]: (h) => (h.ms >= SLOW_MS ? `${h.title} takes ${Math.round(h.ms / 1000)} s to load` : null)
};

const slug = (name: string): string => name.replace(/\.\w+$/, '').replace(NOT_ID, '-').toLowerCase();

type Shape = { id: (path: string) => string; source: (path: string, format: Candidate['format']) => object };

const SHAPES: Record<'file' | 'markdown', Shape> = {
  file: { id: (path) => slug(path.split('/').pop() ?? path), source: (path, format) => ({ kind: 'file', path, format }) },
  markdown: { id: (glob) => slug(glob.split('/').slice(-2, -1)[0] ?? glob), source: (glob) => ({ kind: 'markdown', glob }) }
};

const shapeOf = ({ format }: Candidate): Shape => (format === 'markdown' ? SHAPES.markdown : SHAPES.file);

const specOf = (candidate: Candidate, title: string): string => `${JSON.stringify({ title, blocks: [{ kind: 'table', title, source: shapeOf(candidate).source(candidate.path, candidate.format) }] }, null, 2)}\n`;

export function findingsOf(health: ViewHealth[], candidates: Candidate[], shown: Set<string>): Found[] {
  const found: Found[] = [];

  for (const view of health) {
    for (const finding of Object.keys(VIEW_RULES) as (keyof typeof VIEW_RULES)[]) {
      const line = VIEW_RULES[finding](view);
      line && found.push({ finding, view: view.id, line, files: [] });
    }
  }

  for (const candidate of candidates.filter((c) => !shown.has(c.path)).slice(0, MOST_NEW_VIEWS)) {
    const id = shapeOf(candidate).id(candidate.path);
    found.push({ finding: Finding.NoView, view: id, line: `${candidate.path} has no view yet`, files: [{ path: `${VIEWS}/${id}.json`, content: specOf(candidate, id), base: null }] });
  }

  return found;
}

export type DataAgentPorts = {
  project: string;
  health: () => Promise<ViewHealth[]>;
  candidates: () => Promise<Candidate[]>;
  shown: () => Promise<Set<string>>;
  existing: () => Promise<Proposal[]>;
  save: (proposal: Proposal) => Promise<void>;
  now: () => string;
  newId: () => string;
};

const fingerprintOf = ({ finding, view }: Pick<Found, 'finding' | 'view'>): string => `${finding}:${view}`;

export async function dataAgent(ports: DataAgentPorts): Promise<Proposal[]> {
  const known = new Set((await ports.existing()).filter((p) => p.signal.kind === DATA_SIGNAL).map((p) => p.signal.fingerprint));
  const offered: Proposal[] = [];

  for (const found of findingsOf(await ports.health(), await ports.candidates(), await ports.shown())) {
    if (known.has(fingerprintOf(found))) {
      continue;
    }
    const data: DataProposal = { finding: found.finding, view: found.view, files: found.files };
    const proposal: Proposal = { id: ports.newId(), agent: DATA_AGENT, project: ports.project, route: '/', line: found.line, variant: '', signal: { kind: DATA_SIGNAL, fingerprint: fingerprintOf(found) }, state: ProposalState.Ready, at: ports.now(), data };
    await ports.save(proposal);
    offered.push(proposal);
  }

  return offered;
}
