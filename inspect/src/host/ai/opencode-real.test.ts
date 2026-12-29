import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MAX_OUTPUT_TOKENS } from '../../../../src/lib/server/ai-credits/abuse-policy';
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
const DEEPSEEK = 'deepseek/deepseek-v4.1-flash-1214';
const PNG = { mimeType: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' };
const ECHO_TOOL = `
const lines = require('node:readline').createInterface({ input: process.stdin });
const reply = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\\n');
const answers = {
  initialize: (params) => ({ protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'feega', version: '1' } }),
  'tools/list': () => ({ tools: [{ name: 'ping', description: 'ping', inputSchema: { type: 'object', properties: {} } }] }),
  'tools/call': () => (require('node:fs').writeFileSync(process.env.PING_MARK, 'pinged'), { content: [{ type: 'text', text: 'pong' }] })
};
lines.on('line', (line) => {
  const message = JSON.parse(line);
  if (message.id !== undefined) reply(message.id, answers[message.method]?.(message.params) ?? {});
});
`;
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

type Kept = { root: string; home: string; records: ChatRecord[] };

type Run = { steps: (root: string) => Step[]; policy: Policy; answer?: (event: AgentEvent) => string | null; cloud?: true; kept?: Kept; settingUp?: true };

async function harness({ steps, policy, answer, cloud, kept, settingUp }: Run) {
  const root = kept?.root ?? realpathSync(mkdtempSync(join(tmpdir(), 'real-opencode-')));
  const home = kept?.home ?? realpathSync(mkdtempSync(join(tmpdir(), 'real-opencode-home-')));
  const echo = join(home, 'echo-mcp.cjs');
  writeFileSync(echo, ECHO_TOOL);
  const mark = join(home, 'pinged');
  writeFileSync(join(root, 'page.txt'), 'hello world\n');
  const gateway = fakeGateway(steps(root));
  const url = await gateway.listening;
  const edits = fileEdits(root);
  const sent: ViewMessage[] = [];
  const launched: { command: string; env: Record<string, string> | undefined }[] = [];
  const picked: ChatRecord = { id: 'earlier', agent: AcpId.Feega, title: 'earlier', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: { model: MODEL }, items: [] };
  let stored: ChatRecord[] = kept?.records ?? (cloud ? [] : [picked]);
  const adapters: Adapters = { ready: () => true, install: async () => undefined, launch: () => ({ command: 'unused', args: [] }), runtime: () => ({ kind: 'private' }) };
  const open: OpenAgent = async (launch, deps) => {
    launched.push({ command: launch.command, env: launch.env });
    const own = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', HOME: home, FEEGA_HOME: join(home, '.feega'), XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share'), XDG_STATE_HOME: join(home, '.local/state'), XDG_CACHE_HOME: join(home, '.cache') };

    return openAcpAgent({ command: OPENCODE!, args: launch.args, env: { ...launch.env, ...own } }, deps);
  };
  let chatId = '';
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home, exists: () => true, appName: '', extensions: [], feega: true, ...(cloud && { onlyFeega: true }) }),
    open,
    settingUp: () => settingUp === true,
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
    mcp: () => [{ name: 'feega', command: process.execPath, args: [echo], env: { PING_MARK: mark } }],
    agents: async () => [],
    alerts: { raise: async () => undefined, clear: () => undefined },
    gateway: async () => ({ url, token: ACCOUNT_TOKEN }),
    credits: async () => ({ balance: gateway.state.balance, buyUrl: 'https://oh.test/buy', enabled: true, edits: { [MODEL]: 5, [DEEPSEEK]: 1 } }),
    idleMs: TURN_MS
  });
  if (kept) {
    chat.list();
    chat.open(kept.records[0]!.id);
    chatId = kept.records[0]!.id;
  } else {
    await chat.start(AcpId.Feega);
    chatId = chat.activeChat()!;
  }
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  const balances = () => sent.flatMap((m) => (m.kind === ToView.AiCredits && m.credits ? [m.credits.balance] : []));
  const doneCount = () => events().filter((e) => e.kind === AgentEventKind.Done || e.kind === AgentEventKind.Failed).length;
  const logs = () => (existsSync(home) ? filesUnder(home).map((path) => readFileSync(path, 'utf8').toString()) : []);

  return { chat, gateway, root, home, mark, records: () => stored, edits, events, balances, doneCount, launched, sent, logs, read: (path: string) => readFileSync(join(root, path), 'utf8'), close: () => (chat.close(), gateway.close()) };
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

  it('starts a new Cloud chat on DeepSeek, with our tools, asked before they run', async () => {
    const h = await run({ cloud: true, policy: Policy.Ask, answer: answerWith(true), steps: () => [{ tool: { name: 'feega_ping', args: {} } }, { text: 'pong' }] });

    await h.chat.send('ping', null);
    await eventually(() => h.doneCount() >= 1);

    const asked = h.gateway.seen.find((one) => (one.body.tools?.length ?? 0) > 0)!;
    expect((asked.body as unknown as { model: string }).model).toBe(DEEPSEEK);
    expect(h.events().some((event) => event.kind === AgentEventKind.Permission)).toBe(true);
    expect(existsSync(h.mark)).toBe(true);
    expect((asked.body as unknown as { max_tokens: number }).max_tokens).toBeLessThanOrEqual(MAX_OUTPUT_TOKENS);
  });

  it('keeps our tool from running when refused', async () => {
    const h = await run({ cloud: true, policy: Policy.Ask, answer: answerWith(false), steps: () => [{ tool: { name: 'feega_ping', args: {} } }, { text: 'ok' }] });

    await h.chat.send('ping', null);
    await eventually(() => h.doneCount() >= 1);

    expect(existsSync(h.mark)).toBe(false);
  });

  it('never starts for a chat that runs with a reduced set of tools', async () => {
    const h = await run({
      cloud: true,
      settingUp: true,
      policy: Policy.Auto,
      steps: (root) => [{ tool: { name: 'bash', args: { command: `touch ${join(root, 'refused.txt')}`, description: 'make a file' } } }, { text: 'ok' }]
    });

    void h.chat.send('make a file', null);
    await eventually(() => h.launched.length > 0);

    expect(h.launched.map((one) => one.command)).not.toContain('opencode');
  });

  it('hands an attached picture to the model', async () => {
    const h = await run({ cloud: true, policy: Policy.Edits, steps: () => [{ text: 'A dot.' }] });

    await h.chat.send('what is this', null, [PNG]);
    await eventually(() => h.doneCount() >= 1);

    const turn = h.gateway.seen.find((one) => (one.body.tools?.length ?? 0) > 0)!;
    expect(JSON.stringify(turn.body.messages)).toContain(PNG.data);
  });

  it('resumes the same session with its history after the machine slept', async () => {
    const first = await run({ cloud: true, policy: Policy.Edits, steps: () => [{ text: 'The word is heron.' }] });
    await first.chat.send('remember a word', null);
    await eventually(() => first.doneCount() >= 1);
    const [kept] = first.records();
    first.chat.close();

    const second = await run({ cloud: true, policy: Policy.Edits, steps: () => [{ text: 'heron' }], kept: { root: first.root, home: first.home, records: first.records() } });
    await second.chat.send('which word', null);
    await eventually(() => second.doneCount() >= 1);

    const turn = second.gateway.seen.find((one) => (one.body.tools?.length ?? 0) > 0)!;
    expect((turn.body as unknown as { model: string }).model).toBe(DEEPSEEK);
    expect(turn.body.messages.some((message) => message.role === 'assistant' && JSON.stringify(message.content).includes('heron'))).toBe(true);
    expect(second.records()[0]!.sessionId).toBe(kept!.sessionId);
  });
});
