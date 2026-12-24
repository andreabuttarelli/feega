import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { Caller, machineCallerOf } from './machine-auth';
import { sandboxStore } from './ledger-db';
import { sandboxDeps } from './deps';
import { sandboxDb } from './service-db';
import { Verdict } from './autosave';
import { settle } from './settled';

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_CONFLICT = 409;

export async function settledHandler(request: Request): Promise<Response> {
  const caller = await machineCallerOf(request, {
    secret: env.RELAY_SIGNING_SECRET,
    nowMs: Date.now,
    live: async (sandboxId) => (await sandboxStore(sandboxDb()).live()).find((row) => row.id === sandboxId) ?? null
  });
  if (caller.kind !== Caller.Machine) {
    return json({ error: 'invalid_token' }, { status: HTTP_UNAUTHORIZED });
  }

  const deps = sandboxDeps();
  if (!deps?.github) {
    return json({ saved: null });
  }

  const verdict = await settle({ store: deps.store, provider: deps.provider, saved: deps.saved, copies: deps.copies, github: deps.github, nowMs: deps.nowMs }, caller.sandboxId);

  return json({ saved: verdict }, { status: verdict === Verdict.Busy ? HTTP_CONFLICT : HTTP_OK });
}
