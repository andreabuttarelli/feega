import { randomUUID } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { bindAction, previewOf, runAction, type Scope } from './action-run';
import { ResultKind, type DashboardResult } from './dashboard-run';
import { BlockKind, FieldType, type Block, type Field } from './dashboard-spec';
import { VIEWS_DIR, dashboardStore } from './dashboard-store';
import { envOf } from './env-file';
import type { RemotePorts } from './remote-ports';
import type { Action } from './remote-spec';

export type ActionsGate = { enabled: (id: string) => boolean; enable: (id: string) => void };

type ActionMessage = Extract<HostMessage, { kind: ToHost.ActionPrepare | ToHost.ActionEnable | ToHost.ActionConfirm }>;
type Prepare = Extract<ActionMessage, { kind: ToHost.ActionPrepare }>;

type Deps = {
  root: () => string;
  post: (message: ViewMessage) => unknown;
  ports: RemotePorts;
  gate: ActionsGate;
  last: (id: string) => DashboardResult | undefined;
  refresh: (id: string) => Promise<unknown>;
  forget: () => void;
  now: () => number;
};

type Found = { action: Action; label: string; scope: Scope };
type Pending = { id: string; block: number; label: string; bound: Action };

const LOG_SUFFIX = '.log.jsonl';
const MAX_PENDING = 20;

const Said = {
  Off: 'Actions are off for this view. Turn them on to run this',
  Expired: 'That confirmation expired. Click the action again',
  NoBlock: 'That block is no longer in the view',
  NoAction: 'That action is no longer in the view',
  NoRow: 'That row is no longer there. Refresh the view'
};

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

function rowOf(result: DashboardResult | undefined, m: Prepare) {
  const shown = result?.blocks[m.block];
  const row = shown?.kind === ResultKind.Table && m.row !== undefined ? shown.rows[m.row] : undefined;
  if (!row) {
    throw new Refusal(Said.NoRow);
  }

  return row;
}

const FIND: { [K in BlockKind.Button | BlockKind.Form | BlockKind.Table]: (block: Extract<Block, { kind: K }>, m: Prepare, result: DashboardResult | undefined) => Found } = {
  [BlockKind.Button]: (block) => ({ action: block.action, label: block.label, scope: { input: {} } }),
  [BlockKind.Form]: (block, m) => ({ action: block.action, label: block.submit, scope: { input: inputOf(block.fields, m.input) } }),
  [BlockKind.Table]: (block, m, result) => {
    const one = m.rowAction === undefined ? undefined : block.rowActions?.[m.rowAction];
    if (!one) {
      throw new Refusal(Said.NoAction);
    }

    return { action: one.action, label: one.label, scope: { row: rowOf(result, m), input: {} } };
  }
};

export function actionHost({ root, post, ports, gate, last, refresh, forget, now }: Deps) {
  const pending = new Map<string, Pending>();

  const done = (id: string, block: number, ok: boolean, message: string) => post({ kind: ToView.ActionDone, id, block, ok, message });

  async function log(id: string, line: string) {
    await mkdir(join(root(), VIEWS_DIR), { recursive: true });
    await appendFile(join(root(), VIEWS_DIR, `${id}${LOG_SUFFIX}`), `${line}\n`);
  }

  async function execute(id: string, block: number, bound: Action) {
    const secrets = await envOf(root());
    const outcome = await runAction(bound, { ports, secrets, now, log: (line) => log(id, line) });
    done(id, block, outcome.ok, outcome.message);
    if (outcome.ok && !bound.safe) {
      forget();
      await refresh(id);
    }
  }

  function preview(token: string, entry: Pending) {
    const { target, payload } = previewOf(entry.bound);
    post({ kind: ToView.ActionPreview, token, id: entry.id, block: entry.block, label: entry.label, target, payload, enabled: gate.enabled(entry.id) });
  }

  function remember(entry: Pending): string {
    const token = randomUUID();
    if (pending.size >= MAX_PENDING) {
      pending.delete(pending.keys().next().value as string);
    }
    pending.set(token, entry);

    return token;
  }

  async function prepare(m: Prepare) {
    try {
      const loaded = await dashboardStore(root()).read(m.id);
      const block = loaded.ok ? loaded.dashboard.blocks[m.block] : undefined;
      if (!block || !(block.kind in FIND)) {
        throw new Refusal(Said.NoBlock);
      }
      const { action, label, scope } = (FIND as Record<string, (b: Block, m: Prepare, r: DashboardResult | undefined) => Found>)[block.kind](block, m, last(m.id));
      const bound = bindAction(action, scope);
      if (bound.safe) {
        return await execute(m.id, m.block, bound);
      }
      const entry = { id: m.id, block: m.block, label, bound };
      preview(remember(entry), entry);
    } catch (error) {
      done(m.id, m.block, false, (error as Error).message);
    }
  }

  async function confirm(token: string) {
    const entry = pending.get(token);
    if (!entry) {
      return done('', 0, false, Said.Expired);
    }
    if (!gate.enabled(entry.id)) {
      return done(entry.id, entry.block, false, Said.Off);
    }
    pending.delete(token);
    await execute(entry.id, entry.block, entry.bound);
  }

  function enable(id: string) {
    gate.enable(id);
    for (const [token, entry] of pending) {
      if (entry.id === id) {
        preview(token, entry);
      }
    }
  }

  const handlers: { [K in ActionMessage['kind']]: (m: Extract<ActionMessage, { kind: K }>) => unknown } = {
    [ToHost.ActionPrepare]: prepare,
    [ToHost.ActionEnable]: (m) => enable(m.id),
    [ToHost.ActionConfirm]: (m) => confirm(m.token)
  };

  return { handle: (m: ActionMessage) => (handlers[m.kind] as (m: ActionMessage) => unknown)(m) };
}
