import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hashOfFile } from '../proposals/data-apply';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { saveProposal } from '../proposals/proposal-store';
import { VIEWS_DIR, dashboardStore } from './dashboard-store';
import { PAGE_KIND, parseDashboard } from './dashboard-spec';

export enum PageWrite {
  Saved = 'saved',
  Proposed = 'proposed'
}

export const PAGE_UPDATE = 'page-update';
const PAGE_AGENT = 'agent';
const FINGERPRINT_CHARS = 10;
const JSON_INDENT = 2;

export type PageUpdatePorts = { root: string; now: () => string; newId: () => string };

export type PageUpdated = { ok: true; write: PageWrite.Saved; id: string } | { ok: true; write: PageWrite.Proposed; id: string; proposal: string } | { ok: false; problem: string };

const hashOf = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, FINGERPRINT_CHARS);

const withoutOwnerMark = (spec: unknown): Record<string, unknown> => {
  const { autoUpdate: _ignored, ...rest } = (spec ?? {}) as Record<string, unknown>;

  return rest;
};

export const forNewPage = (spec: unknown): unknown => ((spec as { kind?: unknown } | null)?.kind === PAGE_KIND ? withoutOwnerMark(spec) : spec);

export async function updatePage(ports: PageUpdatePorts, id: string, spec: unknown): Promise<PageUpdated> {
  const store = dashboardStore(ports.root);
  const current = await store.read(id);
  const auto = current.ok && current.dashboard.page === true && current.dashboard.autoUpdate === true;
  const held = current.ok && current.dashboard.page === true && !auto;
  const next = current.ok && current.dashboard.page ? { ...withoutOwnerMark(spec), ...(auto && { autoUpdate: true }) } : spec;

  if (!held) {
    const saved = await store.save(id, next);

    return saved.ok ? { ok: true, write: PageWrite.Saved, id } : saved;
  }

  const parsed = parseDashboard(JSON.stringify(next));
  if (!parsed.ok) {
    return parsed;
  }
  const content = `${JSON.stringify(next, null, JSON_INDENT)}\n`;
  const path = `${VIEWS_DIR}/${id}.json`;
  const base = hashOfFile(await readFile(join(ports.root, path), 'utf8').catch(() => null));
  const proposal: Proposal = {
    id: ports.newId(),
    agent: PAGE_AGENT,
    project: ports.root.split(/[\\/]/).pop() ?? ports.root,
    route: '/',
    line: `${parsed.dashboard.title} has an update waiting`,
    variant: '',
    signal: { kind: PAGE_UPDATE, fingerprint: `${id}:${hashOf(content)}` },
    state: ProposalState.Ready,
    at: ports.now(),
    data: { finding: PAGE_UPDATE, view: id, files: [{ path, content, base }] }
  };
  await saveProposal(ports.root, proposal);

  return { ok: true, write: PageWrite.Proposed, id, proposal: proposal.id };
}
