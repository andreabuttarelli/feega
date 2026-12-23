import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { millicreditsAt, type ModelPrice } from '../../../../src/lib/server/ai-credits/model-prices';
import { AiState, ToView, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { AgentEventKind, type AgentEvent, type OpenAgent } from './agent-session';
import { openAcpAgent } from './acp-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';
import { ItemKind } from './transcript';
import { fileEdits } from '../file-edits';
import type { Adapters } from './adapters';

const OPENCODE = process.env.OPENCODE_BIN;
const MODEL = 'openai/gpt-6.2-sol';
const ACCOUNT_TOKEN = 'account-token-must-never-reach-the-agent';
const START_BALANCE = 1000;
const PRICE: ModelPrice = { models: [MODEL], gateway: MODEL, input: 2, write5m: 2, write1h: 2, read: 0.2, output: 10 };
const USAGE = { prompt_tokens: 1200, completion_tokens: 80 };
const TURN_MS = 60_000;
const POLL_MS = 20;
const SHORT_HOLD_MS = 10;

type Step = { tool: { name: string; args: Record<string, unknown> } } | { text: string } | { hang: true };

type Seen = { authorization: string | undefined; body: { tools?: unknown[]; messages: { role: string; content: unknown }[] } };

const sse = (data: object | string): string => `data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`;

const frame = (delta: object, finish: string | null) => ({ id: 'c1', object: 'chat.completion.chunk', created: 0, model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }] });

const usageFrame = { id: 'c1', object: 'chat.completion.chunk', created: 0, model: MODEL, choices: [], usage: { ...USAGE, total_tokens: USAGE.prompt_tokens + USAGE.completion_tokens } };

const reply = (step: Step): string[] => {
  if ('tool' in step) {
    return [sse(frame({ role: 'assistant', tool_calls: [{ index: 0, id: `call_${step.tool.name}`, type: 'function', function: { name: step.tool.name, arguments: JSON.stringify(step.tool.args) } }] }, null)), sse(frame({}, 'tool_calls'))];
  }
  const text = 'text' in step ? step.text : 'working';

  return [sse(frame({ role: 'assistant', content: text }, null)), ...('text' in step ? [sse(frame({}, 'stop'))] : [])];
};

function fakeGateway(steps: Step[]) {
  const seen: Seen[] = [];
  const settled: number[] = [];
  const state = { balance: START_BALANCE, held: 0, released: 0, hangingClosed: false };
  let next = 0;
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString());
      seen.push({ authorization: req.headers.authorization, body });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const agentTurn = Array.isArray(body.tools) && body.tools.length > 0;
      const step: Step = agentTurn ? (steps[next++] ?? { text: 'done' }) : { text: 'A title' };
      state.held += 1;
      res.on('close', () => !res.writableEnded && ((state.released += 1), (state.hangingClosed = true)));
      reply(step).forEach((line) => res.write(line));
      if ('hang' in step) {
        return;
      }
      const cost = Math.ceil(millicreditsAt(PRICE, { input: USAGE.prompt_tokens, output: USAGE.completion_tokens, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 }) / 1000);
      settled.push(cost);
      state.balance -= cost;
      res.write(sse(usageFrame));
      res.end(sse('[DONE]'));
    });
  });
  const listening = new Promise<string>((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)));

  return { listening, seen, settled, state, close: () => (server.closeAllConnections(), server.close()) };
}

const eventually = async (check: () => boolean, limit = TURN_MS) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > limit) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
};

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);

    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

type Run = { steps: (root: string) => Step[]; policy: Policy; answer?: (event: AgentEvent) => string | null };

async function harness({ steps, policy, answer }: Run) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'real-opencode-')));
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'real-opencode-home-')));
  writeFileSync(join(root, 'page.txt'), 'hello world\n');
  const gateway = fakeGateway(steps(root));
  const url = await gateway.listening;
  const edits = fileEdits(root);
  const sent: ViewMessage[] = [];
  const launched: { command: string; env: Record<string, string> | undefined }[] = [];
  let stored: ChatRecord[] = [{ id: 'earlier', agent: AcpId.Feega, title: 'earlier', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: { model: MODEL }, items: [] }];
  const adapters: Adapters = { ready: () => true, install: async () => undefined, launch: () => ({ command: 'unused', args: [] }), runtime: () => ({ kind: 'private' }) };
  const open: OpenAgent = async (launch, deps) => {
    launched.push({ command: launch.command, env: launch.env });
    const own = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', HOME: home, FEEGA_HOME: join(home, '.feega'), XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share'), XDG_STATE_HOME: join(home, '.local/state'), XDG_CACHE_HOME: join(home, '.cache') };

    return openAcpAgent({ command: OPENCODE!, args: launch.args, env: { ...launch.env, ...own } }, deps);
  };
  let chatId = '';
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: [], home, exists: () => true, appName: '', extensions: [], feega: true }),
    open,
    confirm: async () => true,
    where: () => `project: ${root}`,
    view: () => null,
    adapters,
    post: (message) => {
      sent.push(message);
      if (message.kind === ToView.AiEvent && message.event.kind === AgentEventKind.Permission && answer) {
        const option = answer(message.event);
        const id = message.event.id;
        setTimeout(() => chat.answer(id, option, chatId), SHORT_HOLD_MS);
      }
    },
    write: async (path, content, agent) => void (await edits.agentWrite(path, content, agent)),
    record: async (path, before, after, agent) => void (await edits.agentRecord(path, before, after, agent)),
    policy: { get: () => policy, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    images: imageStore({ dir: join(home, 'images'), maxBytes: 1_000_000 }),
    now: Date.now,
    newId: () => 'chat-1',
    created: () => undefined,
    configured: () => undefined,
    mcp: () => [],
    agents: async () => [],
    alerts: { raise: async () => undefined, clear: () => undefined },
    gateway: async () => ({ url, token: ACCOUNT_TOKEN }),
    credits: async () => ({ balance: gateway.state.balance, buyUrl: 'https://oh.test/buy', enabled: true, edits: { [MODEL]: 5 } }),
    idleMs: TURN_MS
  });
  await chat.start(AcpId.Feega);
  chatId = chat.activeChat()!;
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  const balances = () => sent.flatMap((m) => (m.kind === ToView.AiCredits && m.credits ? [m.credits.balance] : []));
  const doneCount = () => events().filter((e) => e.kind === AgentEventKind.Done || e.kind === AgentEventKind.Failed).length;
  const logs = () => (existsSync(home) ? filesUnder(home).map((path) => readFileSync(path, 'utf8').toString()) : []);

  return { chat, gateway, root, home, edits, events, balances, doneCount, launched, sent, logs, read: (path: string) => readFileSync(join(root, path), 'utf8'), close: () => (chat.close(), gateway.close()) };
}

const answerWith = (allow: boolean) => (event: AgentEvent): string | null => (event.kind === AgentEventKind.Permission ? (event.options.find((option) => option.allows === allow)?.id ?? null) : null);

describe.skipIf(!OPENCODE)('the real OpenCode binary against a fake gateway', () => {
  const open: { close: () => void }[] = [];

  afterEach(() => open.splice(0).forEach((one) => one.close()));

  const run = async (config: Run) => {
    const h = await harness(config);
    open.push(h);

    return h;
  };

  const editPage = (root: string): Step[] => [
    { tool: { name: 'read', args: { filePath: join(root, 'page.txt') } } },
    { tool: { name: 'apply_patch', args: { patchText: '*** Begin Patch\n*** Update File: page.txt\n@@\n-hello world\n+hello feega\n*** End Patch' } } },
    { text: 'Changed it.' }
  ];

  it('edits a file through the relay, settles the credits and undoes like any edit', async () => {
    const h = await run({ policy: Policy.Edits, steps: editPage });

    await h.chat.send('say hello to feega', null);
    await eventually(() => h.doneCount() >= 1);

    expect(h.launched[0].command).toBe('opencode');
    expect(h.read('page.txt')).toBe('hello feega\n');
    expect(h.gateway.settled.length).toBeGreaterThanOrEqual(3);
    await eventually(() => h.balances().length > 0 && h.balances().at(-1) === START_BALANCE - h.gateway.settled.reduce((sum, cost) => sum + cost, 0));
    expect(h.gateway.state.balance).toBeLessThan(START_BALANCE);
    expect(h.edits.history().length).toBeGreaterThan(0);

    await h.edits.undo();

    expect(h.read('page.txt')).toBe('hello world\n');
  });

  it('asks our policy before a command, and a refusal keeps the command from running', async () => {
    const h = await run({
      policy: Policy.Ask,
      answer: answerWith(false),
      steps: (root) => [{ tool: { name: 'bash', args: { command: `touch ${join(root, 'refused.txt')}`, description: 'make a file' } } }, { text: 'Understood.' }]
    });

    await h.chat.send('make a file', null);
    await eventually(() => h.doneCount() >= 1);

    expect(h.events().some((event) => event.kind === AgentEventKind.Permission)).toBe(true);
    expect(existsSync(join(h.root, 'refused.txt'))).toBe(false);
  });

  it('stops mid-turn, hangs up on the gateway and leaves the file as it was', async () => {
    const h = await run({ policy: Policy.Edits, steps: () => [{ hang: true }] });

    void h.chat.send('think for a long time', null);
    await eventually(() => h.gateway.seen.some((one) => (one.body.tools?.length ?? 0) > 0));
    await h.chat.cancel();

    await eventually(() => h.gateway.state.hangingClosed);
    await eventually(() => h.doneCount() >= 1);
    expect(h.read('page.txt')).toBe('hello world\n');
  });

  it('never lets the account token or the lease secret reach the agent output, the transcript or the logs', async () => {
    const h = await run({ policy: Policy.Edits, steps: editPage });

    await h.chat.send('say hello to feega', null);
    await eventually(() => h.doneCount() >= 1);

    const secret = JSON.parse(h.launched[0].env!.OPENCODE_CONFIG_CONTENT).provider.feega.options.apiKey as string;
    const everything = [JSON.stringify(h.sent), JSON.stringify(h.launched.map((one) => Object.keys(one.env ?? {}))), ...h.logs()].join('\n');
    expect(secret.length).toBeGreaterThan(0);
    expect(h.logs().length).toBeGreaterThan(0);
    expect(everything).not.toContain(secret);
    expect(everything).not.toContain(ACCOUNT_TOKEN);
    expect(h.gateway.seen.every((one) => one.authorization === undefined || one.authorization === `Bearer ${ACCOUNT_TOKEN}`)).toBe(true);
  });
});
