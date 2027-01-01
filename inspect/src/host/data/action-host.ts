import { randomUUID } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { OWNER, bindAction, previewOf, runAction, type Scope } from './action-run';
import { ResultKind, type DashboardResult } from './dashboard-run';
import { BlockKind, FieldType, type Block, type Field } from './dashboard-spec';
import { VIEWS_DIR, dashboardStore } from './dashboard-store';
import { envOf } from './env-file';
import { FnMode, Said as FnSaid, type FnHost } from './fn-host';
import { readsOf, type AnyAction, type FnAction, type FnConfig } from './fn-spec';
import { MAX_WRITES_PER_MINUTE, rateLimit } from './rate-limit';
import type { RemotePorts } from './remote-ports';
import { BlockSourceKind } from './spec-kit';
import { mdFiles } from './markdown-files';
import { planEdit } from './table-edit';

export type ActionsGate = { enabled: (id: string) => boolean; enable: (id: string) => void };
export type Actor = { id: string; owner: boolean };

type ActionMessage = Extract<HostMessage, { kind: ToHost.ActionPrepare | ToHost.ActionEnable | ToHost.ActionConfirm | ToHost.FnApprove | ToHost.TableEdit }>;
type Prepare = Extract<ActionMessage, { kind: ToHost.ActionPrepare }>;
type Edit = Extract<ActionMessage, { kind: ToHost.TableEdit }>;

type Deps = {
  root: () => string;
  post: (message: ViewMessage) => unknown;
  ports: RemotePorts;
  gate: ActionsGate;
  fns: FnHost;
  last: (id: string) => DashboardResult | undefined;
  refresh: (id: string) => Promise<unknown>;
  forget: () => void;
  now: () => number;
  mayRead?: (action: AnyAction) => Promise<boolean>;
  maxWrites?: number;
};

type Found = { action: AnyAction; label: string; scope: Scope };
type Pending = { id: string; block: number; label: string; bound: AnyAction; actor: string; key?: string };

const LOG_SUFFIX = '.log.jsonl';
const MAX_PENDING = 20;

export const Said = {
  Off: 'Actions are off for this view. Turn them on to run this',
  Expired: 'That confirmation expired. Click the action again',
  NoBlock: 'That block is no longer in the view',
  NoAction: 'That action is no longer in the view',
  NoRow: 'That row is no longer there. Refresh the view',
  OwnerOnly: 'Only the owner of this editor can approve or turn on actions',
  OtherPerson: 'Someone else asked for this. Ask again to confirm it yourself',
  TooMany: (max: number) => `Too many changes: ${max} a minute for this view. Wait a moment and try again`,
  Approved: 'Functions approved'
};

export const OWNER_ACTOR: Actor = { id: OWNER, owner: true };

class Refusal extends Error {}

function inputOf(fields: Field[], given: Record<string, string> = {}): Scope['input'] {
  const input: Scope['input'] = {};
  for (const field of fields) {
    const raw = (given[field.name] ?? '').trim();
    if (!raw) {
      throw new Refusal(`Fill in ${field.label}`);
    }
    input[field.name] = field.type === FieldType.Number ? Number(raw) : raw;
    if (Number.isNaN(input[field.name])) {
      throw new Refusal(`${field.label} must be a number`);
    }
  }

  return input;
}

function rowOf(result: DashboardResult | undefined, block: number, row: number | undefined) {
  const shown = result?.blocks[block];
  const found = shown?.kind === ResultKind.Table && row !== undefined ? shown.rows[row] : undefined;
  if (!found) {
    throw new Refusal(Said.NoRow);
  }

  return found;
}

const FIND: { [K in BlockKind.Button | BlockKind.Form | BlockKind.Table]: (block: Extract<Block, { kind: K }>, m: Prepare, result: DashboardResult | undefined) => Found } = {
  [BlockKind.Button]: (block) => ({ action: block.action, label: block.label, scope: { input: {} } }),
  [BlockKind.Form]: (block, m) => ({ action: block.action, label: block.submit, scope: { input: inputOf(block.fields, m.input) } }),
  [BlockKind.Table]: (block, m, result) => {
    const one = m.rowAction === undefined ? undefined : block.rowActions?.[m.rowAction];
    if (!one) {
      throw new Refusal(Said.NoAction);
    }

    return { action: one.action, label: one.label, scope: { row: rowOf(result, m.block, m.row), input: {} } };
  }
};

function foundFor(block: Block | undefined, m: Prepare | Edit, result: DashboardResult | undefined): Found {
  if (m.kind === ToHost.TableEdit) {
    if (block?.kind !== BlockKind.Table) {
      throw new Refusal(Said.NoBlock);
    }
    const row = m.row === undefined ? undefined : rowOf(result, m.block, m.row);
    const planned = planEdit(block.writable, { op: m.op, changes: m.changes }, row);

    return { ...planned, scope: { input: {} } };
  }
  if (!block || !(block.kind in FIND)) {
    throw new Refusal(Said.NoBlock);
  }

  return (FIND as Record<string, (b: Block, m: Prepare, r: DashboardResult | undefined) => Found>)[block.kind](block, m, result);
}

const isFn = (action: AnyAction): action is FnAction => action.kind === BlockSourceKind.Fn;

export function actionHost({ root, post, ports, gate, fns, last, refresh, forget, now, mayRead = async () => true, maxWrites = MAX_WRITES_PER_MINUTE }: Deps) {
  const pending = new Map<string, Pending>();
  const limiter = rateLimit(now, maxWrites);

  const done = (id: string, block: number, ok: boolean, message: string) => post({ kind: ToView.ActionDone, id, block, ok, message });
  const configOf = async (id: string): Promise<FnConfig | undefined> => {
    const loaded = await dashboardStore(root()).read(id);

    return loaded.ok ? loaded.dashboard.functions : undefined;
  };
  const isRead = (action: AnyAction, config: FnConfig | undefined) => (isFn(action) ? readsOf(config).has(action.fn) : action.kind !== BlockSourceKind.Markdown && action.safe === 'read');

  async function log(id: string, line: string) {
    await mkdir(join(root(), VIEWS_DIR), { recursive: true });
    await appendFile(join(root(), VIEWS_DIR, `${id}${LOG_SUFFIX}`), `${line}\n`);
  }

  async function execute(entry: Pending, config: FnConfig | undefined) {
    const { id, block, bound, actor } = entry;
    const read = isRead(bound, config);
    if (!read && !limiter.take(id)) {
      return done(id, block, false, Said.TooMany(maxWrites));
    }
    const secrets = await envOf(root());
    const mode = read ? FnMode.Read : FnMode.Write;
    const outcome = await runAction(bound, {
      ports,
      secrets,
      now,
      actor,
      log: (line) => log(id, line),
      fn: (action) => fns.run(id, config, action.fn, action.args, mode, entry.key),
      md: (action) => mdFiles(root()).run(action)
    });
    done(id, block, outcome.ok, outcome.message);
    if (outcome.ok && !read) {
      forget();
      await refresh(id);
    }
  }

  async function enabled(entry: Pending): Promise<boolean> {
    return isFn(entry.bound) ? (await fns.view(entry.id, await configOf(entry.id))).writes : gate.enabled(entry.id);
  }

  async function preview(token: string, entry: Pending) {
    const { target, payload } = previewOf(entry.bound);
    const muteFn = isFn(entry.bound) ? entry.bound.fn : undefined;
    post({ kind: ToView.ActionPreview, token, id: entry.id, block: entry.block, label: entry.label, target, payload, enabled: await enabled(entry), ...(muteFn && { muteFn }) });
  }

  function remember(entry: Pending): string {
    const token = randomUUID();
    if (pending.size >= MAX_PENDING) {
      pending.delete(pending.keys().next().value as string);
    }
    pending.set(token, entry);

    return token;
  }

  async function prepareFn(entry: Pending, action: FnAction, config: FnConfig | undefined) {
    const view = await fns.view(entry.id, config);
    if (view.problem) {
      throw new Refusal(view.problem);
    }
    if (!view.approved) {
      throw new Refusal(FnSaid.NotApproved);
    }
    const ready = { ...entry, bound: { ...action, file: view.file }, key: view.key };
    if (isRead(action, config) || (view.writes && (await fns.muted(entry.id, config, action.fn)))) {
      return execute(ready, config);
    }
    await preview(remember(ready), ready);
  }

  async function prepare(m: Prepare | Edit, actor: Actor) {
    try {
      const loaded = await dashboardStore(root()).read(m.id);
      const block = loaded.ok ? loaded.dashboard.blocks[m.block] : undefined;
      const { action, label, scope } = foundFor(block, m, last(m.id));
      const bound = bindAction(action, scope);
      const entry = { id: m.id, block: m.block, label, bound, actor: actor.id };
      if (isFn(bound)) {
        return await prepareFn(entry, bound, loaded.ok ? loaded.dashboard.functions : undefined);
      }
      if (bound.kind !== BlockSourceKind.Markdown && bound.safe && (await mayRead(bound))) {
        return await execute(entry, undefined);
      }
      await preview(remember(entry), entry);
    } catch (error) {
      done(m.id, m.block, false, (error as Error).message);
    }
  }

  async function confirm(token: string, quiet: boolean, actor: Actor) {
    const entry = pending.get(token);
    if (!entry) {
      return done('', 0, false, Said.Expired);
    }
    if (entry.actor !== actor.id) {
      return done(entry.id, entry.block, false, Said.OtherPerson);
    }
    if (!(await enabled(entry))) {
      return done(entry.id, entry.block, false, Said.Off);
    }
    pending.delete(token);
    const config = await configOf(entry.id);
    if (quiet && actor.owner && isFn(entry.bound)) {
      await fns.mute(entry.id, config, entry.bound.fn);
    }
    await execute(entry, config);
  }

  async function enable(id: string, actor: Actor) {
    if (!actor.owner) {
      return done(id, 0, false, Said.OwnerOnly);
    }
    gate.enable(id);
    await fns.enableWrites(id, await configOf(id));
    for (const [token, entry] of pending) {
      if (entry.id === id) {
        await preview(token, entry);
      }
    }
  }

  async function approve(m: Extract<ActionMessage, { kind: ToHost.FnApprove }>, actor: Actor) {
    if (!actor.owner) {
      return done(m.id, 0, false, Said.OwnerOnly);
    }
    const problem = await fns.approve(m.id, await configOf(m.id), m.key);
    done(m.id, 0, problem === null, problem ?? Said.Approved);
    problem === null && (await refresh(m.id));
  }

  const handlers: { [K in ActionMessage['kind']]: (m: Extract<ActionMessage, { kind: K }>, actor: Actor) => unknown } = {
    [ToHost.ActionPrepare]: prepare,
    [ToHost.TableEdit]: prepare,
    [ToHost.ActionEnable]: (m, actor) => enable(m.id, actor),
    [ToHost.ActionConfirm]: (m, actor) => confirm(m.token, m.quiet === true, actor),
    [ToHost.FnApprove]: approve
  };

  return { handle: (m: ActionMessage, actor: Actor = OWNER_ACTOR) => (handlers[m.kind] as (m: ActionMessage, actor: Actor) => unknown)(m, actor) };
}
