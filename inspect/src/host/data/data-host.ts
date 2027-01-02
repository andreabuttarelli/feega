import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { ToHost, ToView, type Author, type HostMessage, type ViewMessage } from '../../messages';
import { Decision } from '../content/publish-policy';
import { problemWith, typeOfCell } from './column-types';
import { OWNER_ACTOR, actionHost, type ActionsGate } from './action-host';
import { analyticsPort } from './analytics-port';
import { initialControls, type ControlState } from './dashboard-controls';
import { viewRuns } from './view-runs';
import { runDashboard, ResultKind, type DashboardResult } from './dashboard-run';
import { BlockKind, BlockSourceKind, type BlockSource, type Dashboard } from './dashboard-spec';
import { VIEWS_DIR, dashboardStore } from './dashboard-store';
import { Audience, ColumnType, FileFormat, ROW_MAX, ROW_PAGE, Shape, SourceKind, ViewMode, type DataResult, type DataSummary, type Row, type ViewSpec } from './data-model';
import { envOf, type Env } from './env-file';
import { fnHost } from './fn-host';
import { mdFiles } from './markdown-files';
import { memoryFnGate, type FnGate } from './fn-gate';
import { realFnRunner, type FnRunner } from './fn-runner';
import type { FnConfig } from './fn-spec';
import type { PgPort } from './pg-port';
import type { HttpPort } from './source-http';
import { remoteReader, type RemoteReader } from './remote-reader';
import type { RemotePorts } from './remote-ports';
import type { SecretHeaders } from './remote-spec';
import { isAdapterSource, readAdapter, type AnalyticsPort } from './source-adapters';
import { readSource, writeSource, type SourceDeps } from './sources';
import { parseView } from './view-spec';
import { applyViewEdit } from './view-edit';
import { NeedsSecret, type SecretAsk } from './needs-secret';
import { memorySecretGate, secretAsk, type SecretGate } from './secret-gate';
import { SAID, SHARE_HTML_MAX_BYTES, pageShares, type PageShareApi } from './page-share';

type DataMessage = Extract<HostMessage, { kind: ToHost.Data | ToHost.DataRun | ToHost.DataWrite | ToHost.Dashboards | ToHost.DashboardRun | ToHost.ActionPrepare | ToHost.ActionEnable | ToHost.ActionConfirm | ToHost.FnApprove | ToHost.SecretAllow | ToHost.TableEdit | ToHost.PageShare | ToHost.PageUnshare | ToHost.PageAuto | ToHost.ViewEdit | ToHost.ViewState | ToHost.ViewVersions | ToHost.ViewRevert | ToHost.ViewRemove }>;
type Deps = { root: () => string; fence: () => string; appUrl: () => string | null; post: (message: ViewMessage) => unknown; pg: PgPort; http: HttpPort; writes: () => Promise<Decision>; collections: () => Promise<{ id: string; dir: string }[]>; analytics?: AnalyticsPort; connections?: Connections; fns?: { gate?: FnGate; runner?: FnRunner }; maxWrites?: number; pageShares?: PageShareApi; secrets?: SecretGate };
export type Connections = { ports: RemotePorts; gate?: ActionsGate };
type Loaded = { ok: true; spec: ViewSpec } | { ok: false; problem: string };

export { VIEWS_DIR };
const VIEW_FILE = '.json';
const SAFE_ID = /^[A-Za-z0-9][\w.-]*$/;
const ONLY_AGENCY = 'Only the agency can run actions';
const OWNER_ALLOWS = 'Only the owner of this editor can allow this';
const ASK_AGAIN = 'That request changed. Refresh the view and allow it again';
const NEEDS_APPROVAL = 'Your agency has to approve data changes. Ask them to make this one';

const isScalar = (value: unknown) => value === null || ['string', 'number', 'boolean'].includes(typeof value);

const OFFLINE = 'Connections are not available here';
const OFFLINE_PORTS: RemotePorts = { http: () => Promise.reject(new Error(OFFLINE)) };

function memoryGate(): ActionsGate {
  const on = new Set<string>();

  return { enabled: (id) => on.has(id), enable: (id) => void on.add(id) };
}

const usesFunctions = (dashboard: Dashboard) =>
  dashboard.functions !== undefined ||
  dashboard.blocks.some((block) => ('source' in block && block.source.kind === BlockSourceKind.Fn) || ('action' in block && block.action.kind === BlockSourceKind.Fn) || (block.kind === BlockKind.Table && (block.rowActions ?? []).some((one) => one.action.kind === BlockSourceKind.Fn)));

export function dataHost({ root, fence, appUrl, post, pg, http, writes, collections, analytics, connections, fns: fnDeps, maxWrites, pageShares: shareApi, secrets = memorySecretGate() }: Deps) {
  const offered = new Set<string>();
  const ports = connections?.ports ?? OFFLINE_PORTS;
  const fns = fnHost({ root, gate: fnDeps?.gate ?? memoryFnGate(), runner: fnDeps?.runner ?? realFnRunner });
  let env: Env | undefined;
  const remote = remoteReader({ ports, secrets: { value: (name) => env!.value(name), scrub: (text) => env?.scrub(text) ?? text }, now: Date.now });
  const lastControls = new Map<string, ControlState | undefined>();
  const lastResult = new Map<string, DashboardResult>();

  async function ids(): Promise<string[]> {
    const names = await readdir(join(root(), VIEWS_DIR)).catch(() => [] as string[]);

    return names.filter((n) => n.endsWith(VIEW_FILE)).map((n) => basename(n, VIEW_FILE)).sort();
  }

  async function load(id: string): Promise<Loaded> {
    if (!SAFE_ID.test(id)) {
      return { ok: false, problem: `No view named "${id}"` };
    }
    const text = await readFile(join(root(), VIEWS_DIR, `${id}${VIEW_FILE}`), 'utf8').catch(() => null);
    if (text === null) {
      return { ok: false, problem: `No view named "${id}"` };
    }
    const parsed = parseView(text);

    return parsed.ok ? { ok: true, spec: parsed.view } : { ok: false, problem: parsed.problem };
  }

  const visibleTo = (asking: Audience, loaded: Loaded) => asking === Audience.Agency || (loaded.ok && loaded.spec.audience === Audience.Client);

  async function loadFor(id: string, asking: Audience): Promise<Loaded> {
    const loaded = await load(id);

    return visibleTo(asking, loaded) ? loaded : { ok: false, problem: `No view named "${id}"` };
  }

  const limits = new Map<string, number>();

  async function deps(): Promise<SourceDeps & { scrub: (text: string) => string }> {
    const env = await envOf(root());

    return { root: root(), fence: fence(), env, pg, http, appUrl: appUrl(), secrets, scrub: env.scrub };
  }

  const summaryOf = (id: string, loaded: Loaded): DataSummary =>
    loaded.ok
      ? { id, title: loaded.spec.title, description: loaded.spec.description, shape: loaded.spec.show.shape, source: loaded.spec.source.kind, mode: loaded.spec.mode, audience: loaded.spec.audience }
      : { id, title: id, description: '', shape: Shape.Table, source: SourceKind.Files, mode: ViewMode.Read, audience: Audience.Agency, problem: loaded.problem };

  function offer(ask: SecretAsk): SecretAsk {
    offered.add(ask.key);

    return ask;
  }

  async function result(id: string, limit: number, asking: Audience): Promise<DataResult> {
    const loaded = await loadFor(id, asking);
    const at = Date.now();
    if (!loaded.ok) {
      return { id, title: id, description: '', shape: Shape.Table, show: { shape: Shape.Table }, mode: ViewMode.Read, audience: Audience.Agency, source: SourceKind.Files, rows: [], total: 0, at, error: loaded.problem };
    }
    const { spec } = loaded;
    const base = { id, title: spec.title, description: spec.description, shape: spec.show.shape, show: spec.show, mode: spec.mode, audience: spec.audience, source: spec.source.kind, at, write: spec.write, highlight: spec.highlight };
    const context = await deps();
    try {
      const all = await readSource(spec.source, context);

      return { ...base, rows: all.slice(0, limit), total: all.length };
    } catch (error) {
      return { ...base, rows: [], total: 0, error: context.scrub((error as Error).message), ...(error instanceof NeedsSecret && { secret: offer(error.ask) }) };
    }
  }

  async function run(id: string, asking: Audience, asked?: number) {
    const limit = Math.min(ROW_MAX, Math.max(ROW_PAGE, asked ?? limits.get(id) ?? ROW_PAGE));
    limits.set(id, limit);
    post({ kind: ToView.DataResult, result: await result(id, limit, asking) });
  }

  async function list(asking: Audience) {
    const dashboards = new Set((await dashboardStore(root()).list()).map((d) => d.id));
    const names = (await ids()).filter((id) => !dashboards.has(id));
    const loaded = await Promise.all(names.map(async (id) => ({ id, loaded: await load(id) })));
    const summaries = loaded.filter((l) => visibleTo(asking, l.loaded)).map((l) => summaryOf(l.id, l.loaded));
    post({ kind: ToView.DataList, views: summaries });
  }

  async function write(m: Extract<DataMessage, { kind: ToHost.DataWrite }>, asking: Audience) {
    const refused = (id: string, reason: string, audience = Audience.Agency) => post({ kind: ToView.DataWritten, id, key: m.key, column: m.column, ok: false, reason, audience });

    if (m.confirmed !== true) {
      return refused(m.id, 'Confirm the change to write it');
    }
    const loaded = await loadFor(m.id, asking);
    if (!loaded.ok) {
      return refused(m.id, loaded.problem);
    }
    const { spec } = loaded;
    if (spec.mode !== ViewMode.Write || !spec.write) {
      return refused(m.id, 'This view is read-only', spec.audience);
    }
    if (!spec.write.columns.includes(m.column)) {
      return refused(m.id, `The view does not allow editing "${m.column}"`, spec.audience);
    }
    if (asking === Audience.Client && (await writes()) === Decision.Approval) {
      return refused(m.id, NEEDS_APPROVAL, Audience.Client);
    }
    const type = spec.write.types?.[m.column] ?? typeOfCell(m.value) ?? ColumnType.Text;
    const problem = isScalar(m.value) ? problemWith(type, m.value) : 'expects a single value';
    if (problem) {
      return refused(m.id, `"${m.column}" ${problem}`, spec.audience);
    }
    const context = await deps();
    try {
      await writeSource(spec.source, spec.write, { key: m.key, column: m.column, value: m.value }, context);
    } catch (error) {
      return refused(m.id, context.scrub((error as Error).message), spec.audience);
    }
    post({ kind: ToView.DataWritten, id: m.id, key: m.key, column: m.column, ok: true, audience: spec.audience });
    await run(m.id, asking);
  }

  const askOf = (call: { url: string; secrets?: SecretHeaders }, context: { env: Env }) => {
    const ask = secretAsk(call.url, Object.values(call.secrets ?? {}).map(({ secret }) => secret), context.env);

    return ask && !secrets.allowed(ask.key) ? ask : null;
  };

  function askingReader(context: { env: Env }, asks: Map<string, SecretAsk>): RemoteReader {
    return {
      clear: remote.clear,
      read: async (source) => {
        const ask = source.kind === BlockSourceKind.Http ? askOf(source, context) : null;
        if (ask) {
          asks.set(ask.key, offer(ask));
          throw new NeedsSecret(ask);
        }

        return remote.read(source);
      }
    };
  }

  async function readBlockSource(source: BlockSource, context: Awaited<ReturnType<typeof deps>>, id: string, config: FnConfig | undefined, reader: RemoteReader): Promise<Row[]> {
    if (isAdapterSource(source)) {
      return readAdapter(source, { root: root(), md: (one) => mdFiles(root()).read(one), analytics: analytics ?? analyticsPort(reader), remote: reader, fn: (one) => fns.read(id, config, one.fn, one.params ? [one.params] : []) });
    }
    if (source.kind === BlockSourceKind.File) {
      return readSource({ kind: SourceKind.Files, path: source.path, format: source.format, at: source.at }, context);
    }
    const found = (await collections()).find((c) => c.id === source.id);
    if (!found) {
      throw new Error(`No collection named "${source.id}"`);
    }

    return readSource({ kind: SourceKind.Files, path: found.dir, format: FileFormat.Markdown }, context);
  }

  async function readMarkdownFile(path: string, context: Awaited<ReturnType<typeof deps>>): Promise<string> {
    const [row] = await readSource({ kind: SourceKind.Files, path, format: FileFormat.Markdown }, context);

    return String(row?.body ?? '');
  }

  async function dashboard(id: string, asked?: ControlState): Promise<DashboardResult> {
    const loaded = await dashboardStore(root()).read(id);
    if (!loaded.ok) {
      return { id, title: id, description: '', controls: null, state: initialControls(null), options: {}, blocks: [{ kind: ResultKind.Error, title: '', problem: loaded.problem, span: 12, ran: { rows: null, ms: 0, error: loaded.problem } }], at: Date.now() };
    }
    const context = await deps();
    env = context.env;
    lastControls.set(id, asked);
    const asks = new Map<string, SecretAsk>();
    const reader = askingReader(context, asks);
    const result = await runDashboard(id, loaded.dashboard, { read: (source) => readBlockSource(source, context, id, loaded.dashboard.functions, reader), readText: (path) => readMarkdownFile(path, context), now: Date.now }, asked);
    const link = loaded.dashboard.page ? (await pageShares(root()).read())[id] : undefined;
    const withShare = { ...(link ? { ...result, share: { url: link.url } } : result), cardState: await dashboardStore(root()).stateOf(id), ...(asks.size && { secrets: [...asks.values()] }) };
    const shown = usesFunctions(loaded.dashboard) ? { ...withShare, functions: await fns.view(id, loaded.dashboard.functions) } : withShare;
    lastResult.set(id, shown);
    await viewRuns(root()).record(id, shown.blocks).catch(() => undefined);

    return shown;
  }

  const actions = actionHost({
    root,
    post,
    ports,
    fns,
    gate: connections?.gate ?? memoryGate(),
    last: (id) => lastResult.get(id),
    refresh: async (id) => post({ kind: ToView.DashboardResult, result: await dashboard(id, lastControls.get(id)) }),
    forget: remote.clear,
    now: Date.now,
    mayRead: async (action) => action.kind !== BlockSourceKind.Http || !askOf(action, { env: await envOf(root()) }),
    maxWrites
  });

  const note = (id: string, ok: boolean, message: string) => post({ kind: ToView.ActionDone, id, block: 0, ok, message });
  const authored = (m: object) => 'by' in m && Boolean((m as { by?: Author }).by);
  const reshow = async (id: string) => post({ kind: ToView.DashboardResult, result: await dashboard(id, lastControls.get(id)) });

  async function allowSecret(m: Extract<DataMessage, { kind: ToHost.SecretAllow }>, asking: Audience) {
    if (!asAgency(m, asking)) {
      return note(m.id, false, OWNER_ALLOWS);
    }
    if (!offered.has(m.key)) {
      return note(m.id, false, ASK_AGAIN);
    }
    secrets.allow(m.key);

    return (await dashboardStore(root()).read(m.id)).ok ? reshow(m.id) : run(m.id, asking);
  }

  async function sharePage(m: Extract<DataMessage, { kind: ToHost.PageShare }>) {
    const loaded = await dashboardStore(root()).read(m.id);
    if (authored(m)) {
      return note(m.id, false, SAID.owner);
    }
    if (!loaded.ok || !loaded.dashboard.page) {
      return note(m.id, false, SAID.notPage);
    }
    if (!shareApi) {
      return note(m.id, false, SAID.signIn);
    }
    if (Buffer.byteLength(m.html) > SHARE_HTML_MAX_BYTES) {
      return note(m.id, false, SAID.tooLarge);
    }
    try {
      const made = await shareApi.publish({ title: loaded.dashboard.title, html: m.html });
      await pageShares(root()).put(m.id, { id: made.id, url: made.url, at: new Date().toISOString() });
    } catch (error) {
      return note(m.id, false, SAID.failed((error as Error).message));
    }

    return reshow(m.id);
  }

  async function unsharePage(m: Extract<DataMessage, { kind: ToHost.PageUnshare }>) {
    const record = (await pageShares(root()).read())[m.id];
    if (authored(m)) {
      return note(m.id, false, SAID.owner);
    }
    if (record && shareApi) {
      try {
        await shareApi.revoke(record.id);
      } catch (error) {
        return note(m.id, false, SAID.stopped((error as Error).message));
      }
    }
    await pageShares(root()).drop(m.id);

    return reshow(m.id);
  }

  async function autoUpdate(m: Extract<DataMessage, { kind: ToHost.PageAuto }>) {
    if (authored(m)) {
      return note(m.id, false, SAID.ownerAuto);
    }
    const saved = await dashboardStore(root()).setAutoUpdate(m.id, m.on);

    return saved.ok ? reshow(m.id) : note(m.id, false, saved.problem);
  }

  const asAgency = (m: object, asking: Audience) => asking === Audience.Agency && !authored(m);

  async function editView(m: Extract<DataMessage, { kind: ToHost.ViewEdit }>, asking: Audience) {
    const done = asAgency(m, asking) ? await applyViewEdit(root(), m.id, m.edit) : { ok: false as const, problem: ONLY_AGENCY };
    post({ kind: ToView.ViewEdited, id: m.id, edit: m.edit, ok: done.ok, ...(!done.ok && { problem: done.problem }), ...(done.ok && done.removed && { removed: done.removed }) });

    return done.ok && reshow(m.id);
  }

  async function keepState(m: Extract<DataMessage, { kind: ToHost.ViewState }>, asking: Audience) {
    return asAgency(m, asking) && dashboardStore(root()).setState(m.id, m.key, m.value);
  }

  async function versionsOf(m: Extract<DataMessage, { kind: ToHost.ViewVersions }>) {
    return post({ kind: ToView.ViewVersionList, id: m.id, versions: await dashboardStore(root()).versions(m.id) });
  }

  async function revertView(m: Extract<DataMessage, { kind: ToHost.ViewRevert }>, asking: Audience) {
    const done = asAgency(m, asking) ? await dashboardStore(root()).revert(m.id, m.version) : { ok: false as const, problem: ONLY_AGENCY };

    return done.ok ? (await reshow(m.id), versionsOf({ kind: ToHost.ViewVersions, id: m.id })) : note(m.id, false, done.problem);
  }

  async function removeView(m: Extract<DataMessage, { kind: ToHost.ViewRemove }>, asking: Audience) {
    if (!asAgency(m, asking) || !(await dashboardStore(root()).remove(m.id))) {
      return note(m.id, false, ONLY_AGENCY);
    }
    post({ kind: ToView.ViewGone, id: m.id });

    return post({ kind: ToView.DashboardList, dashboards: await dashboardStore(root()).list() });
  }

  const actorOf = (m: object) => {
    const by = (m as { by?: Author }).by;

    return by ? { id: by.userId, owner: false } : OWNER_ACTOR;
  };

  const actionsFor = async (asking: Audience, m: Parameters<typeof actions.handle>[0]) =>
    asking === Audience.Agency ? actions.handle(m, actorOf(m)) : post({ kind: ToView.ActionDone, id: 'id' in m ? m.id : '', block: 0, ok: false, message: ONLY_AGENCY });

  const handlers = {
    [ToHost.Data]: (_m: never, asking: Audience) => list(asking),
    [ToHost.DataRun]: (m: Extract<DataMessage, { kind: ToHost.DataRun }>, asking: Audience) => run(m.id, asking, m.limit),
    [ToHost.DataWrite]: write,
    [ToHost.Dashboards]: async () => post({ kind: ToView.DashboardList, dashboards: await dashboardStore(root()).list() }),
    [ToHost.DashboardRun]: async (m: Extract<DataMessage, { kind: ToHost.DashboardRun }>) => post({ kind: ToView.DashboardResult, result: await dashboard(m.id, m.controls) }),
    [ToHost.ActionPrepare]: async (m: Extract<DataMessage, { kind: ToHost.ActionPrepare }>, asking: Audience) => actionsFor(asking, m),
    [ToHost.ActionEnable]: async (m: Extract<DataMessage, { kind: ToHost.ActionEnable }>, asking: Audience) => actionsFor(asking, m),
    [ToHost.ActionConfirm]: async (m: Extract<DataMessage, { kind: ToHost.ActionConfirm }>, asking: Audience) => actionsFor(asking, m),
    [ToHost.FnApprove]: async (m: Extract<DataMessage, { kind: ToHost.FnApprove }>, asking: Audience) => actionsFor(asking, m),
    [ToHost.TableEdit]: async (m: Extract<DataMessage, { kind: ToHost.TableEdit }>, asking: Audience) => actionsFor(asking, m),
    [ToHost.SecretAllow]: allowSecret,
    [ToHost.PageShare]: sharePage,
    [ToHost.PageUnshare]: unsharePage,
    [ToHost.PageAuto]: autoUpdate,
    [ToHost.ViewEdit]: editView,
    [ToHost.ViewState]: keepState,
    [ToHost.ViewVersions]: versionsOf,
    [ToHost.ViewRevert]: revertView,
    [ToHost.ViewRemove]: removeView
  } as Record<DataMessage['kind'], (m: never, asking: Audience) => Promise<unknown>>;

  return { handle: (m: DataMessage, asking = Audience.Agency) => handlers[m.kind](m as never, asking) };
}
