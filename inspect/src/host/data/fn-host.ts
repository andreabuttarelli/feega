import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FnView } from './dashboard-run';
import type { Row } from './data-model';
import { ROW_MAX } from './data-model';
import { envOf, fileVars } from './env-file';
import { childEnv } from './fn-env';
import type { FnGate } from './fn-gate';
import { approvalKey, graphOf } from './fn-hash';
import { namesOf } from './fn-names';
import type { FnRunner } from './fn-runner';
import { argsProblem, readsOf, type FnConfig } from './fn-spec';
import { rowsOf } from './fn-rows';

export enum FnMode {
  Read = 'read',
  Write = 'write'
}

export type FnResult = { ok: true; value: unknown; ms: number } | { ok: false; message: string; ms: number };

type Deps = { root: () => string; gate: FnGate; runner: FnRunner };

type Located = { ok: true; file: string; names: string[]; reads: string[]; key: string } | { ok: false; problem: string };

const PROBE = ['.ts', '.mjs', '.js'];
const VIEWS = '.feega/views';

export const Said = {
  NoFile: (id: string) => `No functions file for this view. Ask your agent to write ${VIEWS}/${id}.functions.ts`,
  NotApproved: 'The functions file is not approved yet. Read it and approve it first',
  WritesOff: 'Changes are off for this view. Turn them on to run this',
  Changed: 'The functions file changed. Read it and approve it again'
};

export function fnHost({ root, gate, runner }: Deps) {
  async function fileOf(id: string, config: FnConfig | undefined): Promise<string | null> {
    if (config?.file) {
      return config.file;
    }
    for (const ext of PROBE) {
      const file = `${VIEWS}/${id}.functions${ext}`;
      if (await readFile(join(root(), file)).then(() => true, () => false)) {
        return file;
      }
    }

    return null;
  }

  async function locate(id: string, config: FnConfig | undefined): Promise<Located> {
    const file = await fileOf(id, config);
    if (!file) {
      return { ok: false, problem: Said.NoFile(id) };
    }
    const graph = await graphOf(root(), file);
    const source = await readFile(join(root(), file), 'utf8').catch(() => null);
    if (!graph.ok || source === null) {
      return { ok: false, problem: graph.ok ? `${file} cannot be read` : graph.problem };
    }
    const reads = [...readsOf(config)].sort();

    return { ok: true, file, names: namesOf(source), reads, key: approvalKey(graph.hash, reads) };
  }

  async function view(id: string, config: FnConfig | undefined): Promise<FnView> {
    const found = await locate(id, config);
    if (!found.ok) {
      return { file: '', names: [], reads: [], key: '', approved: false, writes: false, problem: found.problem };
    }

    return { file: found.file, names: found.names, reads: found.reads, key: found.key, approved: gate.approved(id, found.key), writes: gate.writes(id, found.key) };
  }

  async function approve(id: string, config: FnConfig | undefined, key: string): Promise<string | null> {
    const found = await locate(id, config);
    if (!found.ok) {
      return found.problem;
    }
    if (found.key !== key) {
      return Said.Changed;
    }
    gate.approve(id, found.key);

    return null;
  }

  async function enableWrites(id: string, config: FnConfig | undefined): Promise<string | null> {
    const found = await locate(id, config);
    if (!found.ok) {
      return found.problem;
    }
    if (!gate.approved(id, found.key)) {
      return Said.NotApproved;
    }
    gate.enableWrites(id, found.key);

    return null;
  }

  async function run(id: string, config: FnConfig | undefined, fn: string, args: unknown[], mode: FnMode, expectKey?: string): Promise<FnResult> {
    const refuse = (message: string): FnResult => ({ ok: false, message, ms: 0 });
    const found = await locate(id, config);
    if (!found.ok) {
      return refuse(found.problem);
    }
    if (expectKey !== undefined && found.key !== expectKey) {
      return refuse(Said.Changed);
    }
    if (!gate.approved(id, found.key)) {
      return refuse(Said.NotApproved);
    }
    if (mode === FnMode.Write && !gate.writes(id, found.key)) {
      return refuse(Said.WritesOff);
    }
    const problem = argsProblem(config, fn, args);
    if (problem) {
      return refuse(problem);
    }
    const env = childEnv(await fileVars(root()), process.env);
    const scrub = (await envOf(root())).scrub;
    const outcome = await runner({ root: root(), file: join(root(), found.file), fn, args, env });

    return outcome.ok ? { ok: true, value: outcome.value, ms: outcome.ms } : { ok: false, message: scrub(outcome.message), ms: outcome.ms };
  }

  async function read(id: string, config: FnConfig | undefined, fn: string, params: unknown[]): Promise<Row[]> {
    const outcome = await run(id, config, fn, params, FnMode.Read);
    if (!outcome.ok) {
      throw new Error(outcome.message);
    }

    return rowsOf(outcome.value, fn).slice(0, ROW_MAX);
  }

  return {
    view,
    approve,
    enableWrites,
    run,
    read,
    locate,
    muted: async (id: string, config: FnConfig | undefined, fn: string) => {
      const found = await locate(id, config);

      return found.ok && gate.muted(id, found.key, fn);
    },
    mute: async (id: string, config: FnConfig | undefined, fn: string) => {
      const found = await locate(id, config);
      found.ok && gate.mute(id, found.key, fn);
    }
  };
}

export type FnHost = ReturnType<typeof fnHost>;
