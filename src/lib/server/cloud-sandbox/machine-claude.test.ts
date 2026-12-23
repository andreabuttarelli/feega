import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accountToken } from '../../../../inspect/src/host/account';
import { creditsRelay } from '../../../../inspect/src/host/ai/credits-relay';
import { machineAccountStore } from '../../../../inspect/src/host/machine-credential';
import { Reserve, type Hold, type Ledger } from '../ai-credits/ledger';
import { forwardCountTokens, forwardMessages, type ProxyDeps } from '../ai-credits/messages-proxy';
import { UpstreamKind } from '../ai-credits/upstream';
import { Caller, machineCallerOf } from './machine-auth';
import { mintCredential } from './machine-credential';

const CLAUDE = process.env.FEEGA_REAL_CLAUDE;
const SECRET = 'relay-signing-secret';
const SOLD_ENV = { ANTHROPIC_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-5-6', ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5', ANTHROPIC_SMALL_FAST_MODEL: 'claude-haiku-5-5', CLAUDE_CODE_MAX_OUTPUT_TOKENS: '64000' };

const events = (list: object[]) => list.map((event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`).join('');

function reply(block: object, stop: string): string {
  const open = (block as { type: string }).type === 'tool_use' ? { ...block, input: {} } : { type: 'text', text: '' };
  const delta = (block as { type: string }).type === 'tool_use' ? { type: 'input_json_delta', partial_json: JSON.stringify((block as { input: unknown }).input) } : { type: 'text_delta', text: (block as { text: string }).text };

  return events([
    { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'anthropic/claude-sonnet-5.6', content: [], stop_reason: null, usage: { input_tokens: 100, cache_read_input_tokens: 50, cache_creation_input_tokens: 20, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: open },
    { type: 'content_block_delta', index: 0, delta },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 50 } },
    { type: 'message_stop' }
  ]);
}

describe.skipIf(!CLAUDE)('the real Claude Code on a Cloud machine, against a fake gateway', () => {
  it('edits a file through our proxy, spending the team credits, with the token nowhere', async () => {
    const work = mkdtempSync(join(tmpdir(), 'feega-work-'));
    const home = mkdtempSync(join(tmpdir(), 'feega-home-'));
    const target = join(work, 'hello.txt');
    writeFileSync(target, 'before');

    const sent: { url: string; auth: string | null; model: string; only: unknown; body: string }[] = [];
    const model = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = String(init?.body ?? '');
      const parsed = JSON.parse(body);
      sent.push({ url: String(input), auth: new Headers(init?.headers).get('authorization'), model: parsed.model, only: parsed.providerOptions?.gateway?.only, body });
      const done = body.includes('tool_result');

      return new Response(done ? reply({ type: 'text', text: 'Done.' }, 'end_turn') : reply({ type: 'tool_use', id: 'toolu_1', name: 'Write', input: { file_path: target, content: 'after' } }, 'tool_use'), { headers: { 'content-type': 'text/event-stream' } });
    }) as typeof fetch;

    const holds: Hold[] = [];
    const settled: number[] = [];
    const ledger: Ledger = { balance: async () => 0, closeStale: async () => ({ settled: 0, released: 0, unbilledMillicredits: 0 }), progress: async () => undefined, grantCheckout: async () => true, reserve: async (hold) => (holds.push(hold), Reserve.Ok), markForwarded: async () => undefined, settle: async (_id, millicredits) => (settled.push(millicredits), millicredits), release: async () => undefined };
    const deps: ProxyDeps = { ledger, send: model, upstream: { kind: UpstreamKind.Gateway, url: 'https://gateway.test', key: 'oidc-now' }, alert: async () => undefined, newId: () => `r${holds.length}`, buyUrl: 'https://x', user: 'u', wait: async () => undefined, full: async () => false, catalogue: async () => undefined };

    const now = Date.now();
    const token = await mintCredential({ sbx: 's', org: 'o', sub: 'u' }, SECRET, now);
    const file = join(home, 'credential');
    writeFileSync(file, JSON.stringify({ token, expires_at: Math.floor(now / 1000) + 1200 }));
    const store = machineAccountStore({ FEEGA_MACHINE_CREDENTIAL: file });

    const controlPlane = (async (url: string, init: RequestInit) => {
      const request = new Request(url, init);
      const caller = await machineCallerOf(request, { secret: SECRET, nowMs: Date.now, live: async () => ({ orgId: 'o' }) });
      if (caller.kind !== Caller.Machine) {
        return new Response('{}', { status: 401 });
      }

      return url.includes('count_tokens') ? forwardCountTokens(request, deps) : forwardMessages(request, caller.orgId, deps);
    }) as unknown as typeof fetch;

    const relay = creditsRelay({ gateway: async () => ({ url: 'https://oh.test/api/v1/ai', token: (await accountToken(store))! }), send: controlPlane });
    const lease = await relay.lease('chat');
    const env = { PATH: process.env.PATH, HOME: home, ANTHROPIC_BASE_URL: lease.url, ANTHROPIC_AUTH_TOKEN: lease.secret, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', ...SOLD_ENV };

    const output = await new Promise<string>((resolve) => {
      const child = spawn(CLAUDE!, ['-p', 'change hello.txt to after', '--permission-mode', 'bypassPermissions'], { cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'] });
      let all = '';
      child.stdout.on('data', (chunk) => (all += chunk));
      child.stderr.on('data', (chunk) => (all += chunk));
      child.on('close', () => resolve(all));
    });
    relay.close();

    expect(readFileSync(target, 'utf8')).toBe('after');
    expect(holds.length).toBeGreaterThanOrEqual(2);
    expect(settled).toHaveLength(holds.length);
    expect(sent.every((call) => call.auth === 'Bearer oidc-now' && call.model.startsWith('anthropic/') && JSON.stringify(call.only) === '["anthropic"]')).toBe(true);
    expect(output).not.toContain(token);
    expect(sent.some((call) => call.body.includes(token))).toBe(false);
    rmSync(work, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }, 120_000);
});
