import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { BlockSourceKind, Provider, type BlockSource } from './dashboard-spec';
import type { Row } from './data-model';
import type { MdSource } from './markdown-files';
import type { RemoteReader } from './remote-reader';
import type { Remote } from './remote-spec';

type Analytics = Extract<BlockSource, { kind: BlockSourceKind.Analytics }>;
type Local = Exclude<BlockSource, { kind: BlockSourceKind.Collection | BlockSourceKind.File }>;

export type AnalyticsPort = (source: Analytics) => Promise<Row[]>;
export type FnReader = (source: Extract<BlockSource, { kind: BlockSourceKind.Fn }>) => Promise<Row[]>;
export type MdReader = (source: MdSource) => Promise<Row[]>;
export type AdapterDeps = { root: string; analytics?: AnalyticsPort; remote?: Pick<RemoteReader, 'read'>; fn?: FnReader; md?: MdReader };

const NO_REMOTE = 'Connections are not available here';
const viaRemote = (source: Remote, { remote }: AdapterDeps): Promise<Row[]> => (remote ? remote.read(source) : Promise.reject(new Error(NO_REMOTE)));

type FlowFile = { name?: string; slug?: string; start?: string; audience?: string; steps?: { url?: string; kind?: string; label?: string }[]; findings?: { step?: number; kind?: string; message?: string; suggestion?: string; route?: string }[] };

const FLOWS_DIR = '.feega/flows';
const JSON_FILE = /\.json$/;

export const PROVIDER_NAMES: Record<Provider, string> = {
  [Provider.Posthog]: 'PostHog',
  [Provider.Plausible]: 'Plausible',
  [Provider.Ga4]: 'Google Analytics'
};

async function flowsOf(root: string): Promise<FlowFile[]> {
  const names = (await readdir(join(root, FLOWS_DIR)).catch(() => [] as string[])).filter((name) => JSON_FILE.test(name)).sort();
  const flows = await Promise.all(names.map((name) => readFile(join(root, FLOWS_DIR, name), 'utf8').then((text) => JSON.parse(text) as FlowFile).catch(() => null)));

  return flows.flatMap((flow) => flow ?? []);
}

const ADAPTERS: { [K in Local['kind']]: (source: Extract<Local, { kind: K }>, deps: AdapterDeps) => Promise<Row[]> } = {
  [BlockSourceKind.Flows]: async (_source, { root }) =>
    (await flowsOf(root)).flatMap((flow) =>
      (flow.steps ?? []).map((step, index) => ({ flow: flow.name ?? '', slug: flow.slug ?? '', start: flow.start ?? '', audience: flow.audience ?? '', step: index + 1, kind: step.kind ?? '', label: step.label ?? '', url: step.url ?? '' }))
    ),
  [BlockSourceKind.Checks]: async (_source, { root }) =>
    (await flowsOf(root)).flatMap((flow) => (flow.findings ?? []).map((finding) => ({ flow: flow.name ?? '', slug: flow.slug ?? '', step: finding.step ?? 0, kind: finding.kind ?? '', message: finding.message ?? '', suggestion: finding.suggestion ?? '', route: finding.route ?? '' }))),
  [BlockSourceKind.Composio]: viaRemote,
  [BlockSourceKind.Http]: viaRemote,
  [BlockSourceKind.Mcp]: viaRemote,
  [BlockSourceKind.Markdown]: (source, { md }) => (md ? md(source) : Promise.reject(new Error('Markdown files are not available here'))),
  [BlockSourceKind.Fn]: (source, { fn }) => (fn ? fn(source) : Promise.reject(new Error('Functions are not available here'))),
  [BlockSourceKind.Analytics]: (source, { analytics }) =>
    analytics ? analytics(source) : Promise.reject(new Error(`${PROVIDER_NAMES[source.provider]} is not connected. Connect it in the team integrations to read "${source.report}"`))
};

export const isAdapterSource = (source: BlockSource): source is Local => source.kind !== BlockSourceKind.Collection && source.kind !== BlockSourceKind.File;

export const readAdapter = (source: Local, deps: AdapterDeps): Promise<Row[]> => (ADAPTERS[source.kind] as (s: Local, d: AdapterDeps) => Promise<Row[]>)(source, deps);
