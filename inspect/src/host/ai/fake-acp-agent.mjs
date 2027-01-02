import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { basename, dirname, join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { agent, methods, ndJsonStream, PROTOCOL_VERSION, RequestError } from '@agentclientprotocol/sdk';

const SESSION = 'fake-session';
const AUTO_START = process.argv.includes('auto-start');
const MODES = [
  { id: 'default', name: 'Default', description: 'Ask before changes' },
  { id: 'acceptEdits', name: 'Accept edits', description: 'Apply file edits without asking' },
  { id: 'plan', name: 'Plan', description: 'Plan without editing' },
  ...(AUTO_START ? [{ id: 'auto', name: 'Auto', description: 'The agent decides' }, { id: 'bypassPermissions', name: 'Bypass', description: 'No questions' }] : [])
];
const START_MODE = AUTO_START ? 'auto' : 'default';
const MODELS = process.env.FAKE_MODELS ? JSON.parse(process.env.FAKE_MODELS) : [
  { value: 'sonnet', name: 'Sonnet', description: 'Balanced' },
  { value: 'haiku', name: 'Haiku', description: 'Fast' }
];
const EFFORTS = [
  { value: 'low', name: 'Low' },
  { value: 'medium', name: 'Medium' },
  { value: 'high', name: 'High' }
];
const chosen = { model: process.env.FAKE_MODEL ?? 'sonnet', effort: process.env.FAKE_EFFORT ?? 'medium' };
const effortsNow = () => (chosen.model === process.env.FAKE_SHORT_EFFORT_MODEL ? EFFORTS.filter((e) => e.value !== 'high') : EFFORTS);
const configOptions = () => [
  { id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: chosen.model, options: MODELS },
  { id: 'effort', name: 'Effort', category: 'thought_level', type: 'select', currentValue: chosen.effort, options: effortsNow() },
  { id: 'mode', name: 'Mode', category: 'mode', type: 'select', currentValue: 'default', options: MODES.map((m) => ({ value: m.id, name: m.name })) },
  { id: 'fast', name: 'Fast mode', category: 'speed', type: 'boolean', currentValue: false }
];
const SESSION_MODELS = process.argv.includes('models');
const UNCATEGORIZED = process.argv.includes('uncategorized');
const NO_MODELS = process.argv.includes('no-models');
const QUOTA = process.argv.includes('quota');
const BILL_COUNT = { inputTokens: 100, outputTokens: 20, cachedReadTokens: 900, totalTokens: 1020 };
const BILL = { usage: BILL_COUNT, _meta: { quota: { model_usage: [{ model: 'claude-sonnet-5-6', token_count: BILL_COUNT }] } } };
const quotaPools = (usedPercent) => ({ pools: [{ poolId: 'plan', label: 'Plan usage', meters: [{ meterId: 'five_hour', window: 'PT5H', usedPercent }] }] });
const uncategorizedOptions = () => [
  { id: 'model', name: 'Model', type: 'select', currentValue: chosen.model, options: MODELS },
  { id: 'reasoning_effort', name: 'Reasoning effort', type: 'select', currentValue: chosen.effort, options: EFFORTS },
  { id: 'thought_level', name: 'Thought level', type: 'select', currentValue: chosen.effort, options: EFFORTS }
];
const sessionModels = () => ({ currentModelId: chosen.model, availableModels: MODELS.map((m) => ({ modelId: m.value, name: m.name, description: m.description })) });
const WRITTEN = 'written by the agent\n';
const EDIT_STEPS = Number(process.env.FAKE_EDIT_STEPS ?? 40);
const EDIT_PAUSE_MS = Number(process.env.FAKE_EDIT_PAUSE_MS ?? 2500);

const chunk = (text) => ({ sessionId: SESSION, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } });

let cancelled = null;
let cancelNow = false;
let wakeOnCancel = null;

const pause = (ms) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, Number(ms));
    wakeOnCancel = () => {
      clearTimeout(timer);
      resolve();
    };
  });

const endOf = () => (cancelNow ? 'cancelled' : 'end_turn');

const announce = (cx, toolCallId, path) =>
  cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId, title: `Edit ${path}`, kind: 'edit', status: 'in_progress', locations: [{ path: join(process.cwd(), path) }] } });

const finish = (cx, toolCallId) => cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call_update', toolCallId, status: 'completed' } });

const onDisk = (act) => async (cx, path) => {
  await announce(cx, 'disk-1', path);
  act(join(process.cwd(), path));
  await finish(cx, 'disk-1');
  return 'end_turn';
};

const put = (full) => {
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, WRITTEN);
};

const LINKS_REPLY = 'I checked the numbers and put the findings on a board.\n\nThe signups are in [posts](feega:table/posts), the weekly trend is in [Launch week](feega:view/launch), and the card to review is [the promo card](feega:element/pricing-redesign/promo). The whole thread is on [Pricing redesign](feega:board/pricing-redesign).';

const STREAMED_REPLY = process.env.FAKE_REPLY_FILE ? readFileSync(process.env.FAKE_REPLY_FILE, 'utf8') : 'The **pricing page** has three plans and one problem.\n\nThe header sits at `24px` while the cards use `32px`:\n\n```css\n.plan {\n  padding: 32px;\n\n  gap: 16px;\n}\n```\n\n| Plan | Price |\n| --- | --- |\n| Free | 0 |\n| Pro | 12 |\n\nI will align both to the 32px scale.';

const handlers = {
  links: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk(LINKS_REPLY));
    return 'end_turn';
  },
  echo: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk(textOf(cx.params.prompt)));
    return 'end_turn';
  },
  exec: async (cx, encoded) => {
    const command = encoded.replaceAll('+', ' ');
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'exec-1', title: command, kind: 'execute', status: 'pending', rawInput: { command } } });
    const answer = await cx.client.request(methods.client.session.requestPermission, {
      sessionId: SESSION,
      toolCall: { toolCallId: 'exec-1', title: command, kind: 'execute', rawInput: { command } },
      options: [
        { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
        { optionId: 'reject', name: 'Reject', kind: 'reject_once' }
      ]
    });
    await cx.client.notify(methods.client.session.update, chunk(answer.outcome.outcome === 'selected' && answer.outcome.optionId === 'allow' ? 'ran' : 'denied'));
    return 'end_turn';
  },
  ingest: async (cx) => {
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'fetch-1', title: 'WebFetch https://example.com', kind: 'fetch', status: 'in_progress' } });
    await finish(cx, 'fetch-1');
    return 'end_turn';
  },
  send: async (cx) => {
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'send-1', title: 'composio GMAIL_SEND_EMAIL', kind: 'other', status: 'pending' } });
    const answer = await cx.client.request(methods.client.session.requestPermission, {
      sessionId: SESSION,
      toolCall: { toolCallId: 'send-1', title: 'composio GMAIL_SEND_EMAIL', kind: 'other' },
      options: [
        { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
        { optionId: 'reject', name: 'Reject', kind: 'reject_once' }
      ]
    });
    await cx.client.notify(methods.client.session.update, chunk(answer.outcome.outcome === 'selected' && answer.outcome.optionId === 'allow' ? 'sent' : 'denied'));
    return 'end_turn';
  },
  feega: async (cx, tool) => {
    const title = `feega: ${tool}`;
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'feega-1', title, kind: 'other', status: 'pending' } });
    const answer = await cx.client.request(methods.client.session.requestPermission, {
      sessionId: SESSION,
      toolCall: { toolCallId: 'feega-1', title, kind: 'other' },
      options: [
        { optionId: 'allow', name: 'Yes', kind: 'allow_once' },
        { optionId: 'reject', name: 'No', kind: 'reject_once' }
      ]
    });
    await cx.client.notify(methods.client.session.update, chunk(answer.outcome.outcome === 'selected' && answer.outcome.optionId === 'allow' ? 'ran' : 'denied'));
    return 'end_turn';
  },
  feega: async (cx, tool) => {
    const title = `feega: ${tool}`;
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'feega-1', title, kind: 'other', status: 'pending' } });
    const answer = await cx.client.request(methods.client.session.requestPermission, {
      sessionId: SESSION,
      toolCall: { toolCallId: 'feega-1', title, kind: 'other' },
      options: [
        { optionId: 'allow', name: 'Yes', kind: 'allow_once' },
        { optionId: 'reject', name: 'No', kind: 'reject_once' }
      ]
    });
    await cx.client.notify(methods.client.session.update, chunk(answer.outcome.outcome === 'selected' && answer.outcome.optionId === 'allow' ? 'ran' : 'denied'));
    return 'end_turn';
  },
  subagents: async (cx, step) => {
    const pause = () => new Promise((resolve) => setTimeout(resolve, Number(step)));
    const subs = [['Audit headings', 'Read app.css'], ['Check contrast', 'Grep contrast'], ['Find dead links', 'Fetch /about']];
    const note = (update) => cx.client.notify(methods.client.session.update, { sessionId: SESSION, update });
    for (const [i, [name, child]] of subs.entries()) {
      await note({ sessionUpdate: 'tool_call', toolCallId: `task-${i + 1}`, title: name, kind: 'think', status: 'in_progress', rawInput: { description: name, subagent_type: 'general-purpose' }, _meta: { claudeCode: { toolName: 'Task' } } });
      await note({ sessionUpdate: 'tool_call', toolCallId: `child-${i + 1}`, title: child, kind: 'read', status: 'in_progress', _meta: { claudeCode: { toolName: 'Read', parentToolUseId: `task-${i + 1}` } } });
    }
    await pause();
    await note({ sessionUpdate: 'tool_call_update', toolCallId: 'task-1', status: 'completed' });
    await pause();
    await note({ sessionUpdate: 'tool_call_update', toolCallId: 'task-2', status: 'completed' });
    await note({ sessionUpdate: 'tool_call_update', toolCallId: 'task-3', status: 'completed' });
    return 'end_turn';
  },
  shoot: async (cx) => {
    const content = [{ type: 'content', content: { type: 'image', mimeType: 'image/png', data: 'iVBORw0KGgo=' } }];
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'shot-1', title: 'Screenshot', kind: 'other', status: 'in_progress' } });
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call_update', toolCallId: 'shot-1', status: 'completed', content } });
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call_update', toolCallId: 'shot-1', title: 'Screenshot taken' } });
    await cx.client.notify(methods.client.session.update, chunk('shot'));
    return 'end_turn';
  },
  say: async (cx, file) => {
    await cx.client.notify(methods.client.session.update, chunk(readFileSync(file, 'utf8')));
    return 'end_turn';
  },
  delegate: async (cx, encoded) => {
    const [title, task] = encoded.split('|').map((part) => part.replaceAll('+', ' '));
    const reply = await fetch(`http://${flagValue('bridge')}/delegate`, { method: 'POST', headers: { authorization: `Bearer ${flagValue('token')}`, 'content-type': 'application/json' }, body: JSON.stringify({ chat: flagValue('chat'), title, task }) }).then((response) => response.json());
    await cx.client.notify(methods.client.session.update, chunk(reply.ok ? `Started ${title} in the background. Carrying on.` : `Refused: ${reply.error}`));
    return 'end_turn';
  },
  report: async (cx, ms) => {
    await new Promise((resolve) => setTimeout(resolve, Number(ms)));
    await cx.client.notify(methods.client.session.update, chunk('Audited the footer: two contrast issues and one dead link.'));
    return 'end_turn';
  },
  standardagent: async (cx) => {
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'agent-std', name: 'Agent', title: 'Audit', kind: 'think', status: 'in_progress', rawInput: { description: 'Audit accessibility', run_in_background: true } } });
    return 'end_turn';
  },
  subagentupdate: async (cx) => {
    const note = (update) => cx.client.notify(methods.client.session.update, { sessionId: SESSION, update });
    await note({ sessionUpdate: 'subagent_update', sessionId: 'child-1', title: 'Audit headings', state: { state: 'running' } });
    await note({ sessionUpdate: 'subagent_update', sessionId: 'child-1', state: { state: 'idle', stopReason: 'end_turn' } });
    return 'end_turn';
  },
  asynctask: async (cx) => {
    const note = (update) => cx.client.notify(methods.client.session.update, { sessionId: SESSION, update });
    await note({ sessionUpdate: 'async_task_spawned', asyncTaskId: 'task-1', name: 'sleep 30', taskType: 'shell', canStop: true });
    await cx.client.notify(methods.client.session.update, chunk('after'));
    return 'end_turn';
  },
  outlive: async (cx, seconds) => {
    const command = `sleep ${seconds}`;
    spawn('sleep', [String(seconds)], { stdio: 'ignore' }).unref();
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'bg-1', title: command, kind: 'execute', status: 'in_progress', rawInput: { command } } });
    await finish(cx, 'bg-1');
    return 'end_turn';
  },
  model: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk(`on ${chosen.model} at ${chosen.effort}`));
    return 'end_turn';
  },
  hello: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk('Hel'));
    await cx.client.notify(methods.client.session.update, chunk('lo'));
    return 'end_turn';
  },
  write: async (cx, path) => {
    const toolCallId = 'call-1';
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId, title: `Write ${path}`, kind: 'edit', status: 'pending', content: [{ type: 'diff', path, oldText: null, newText: WRITTEN }] } });
    const answer = await cx.client.request(methods.client.session.requestPermission, {
      sessionId: SESSION,
      toolCall: { toolCallId, title: `Write ${path}`, kind: 'edit' },
      options: [
        { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
        { optionId: 'reject', name: 'Reject', kind: 'reject_once' }
      ]
    });
    if (answer.outcome.outcome !== 'selected' || answer.outcome.optionId !== 'allow') {
      await cx.client.notify(methods.client.session.update, chunk('denied'));
      return 'end_turn';
    }
    await cx.client.request(methods.client.fs.writeTextFile, { sessionId: SESSION, path, content: WRITTEN });
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call_update', toolCallId, status: 'completed' } });
    await cx.client.notify(methods.client.session.update, chunk('done'));
    return 'end_turn';
  },
  applied: async (cx, path) => {
    const text = JSON.stringify({ files: [path, '.feega/design-links.json'], next: readFileSync(new URL('../design-data/placed.ts', import.meta.url), 'utf8').split("'")[1] });
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'apply-1', title: 'mcp__feega__feega_designs_apply', kind: 'other', status: 'pending' } });
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call_update', toolCallId: 'apply-1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text } }] } });
    return handlers.write(cx, join(cwd, path));
  },
  edits: async (cx, path) => {
    const full = join(process.cwd(), path);
    const who = basename(process.cwd());
    for (let step = 1; step <= EDIT_STEPS; step++) {
      await announce(cx, `edits-${step}`, path);
      writeFileSync(full, readFileSync(full, 'utf8').replace(/<h1[^>]*>.*<\/h1>/, `<h1 style="color:hsl(${step * 70} 80% 45%)">${who} step ${step}</h1>`));
      await finish(cx, `edits-${step}`);
      await new Promise((resolve) => setTimeout(resolve, EDIT_PAUSE_MS));
    }
    return 'end_turn';
  },
  cwd: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk(cwd));
    return 'end_turn';
  },
  titled: async (cx, path) => {
    process.env.FAKE_STARTED_FILE && writeFileSync(process.env.FAKE_STARTED_FILE, String(Date.now()));
    await announce(cx, 'disk-1', path);
    put(join(process.cwd(), path));
    await finish(cx, 'disk-1');
    for (const piece of ['Made the heading bigger.\n\n<!-- fee', 'ga-title: Bigger heading | The ', 'heading is larger now. -->']) {
      await cx.client.notify(methods.client.session.update, chunk(piece));
    }
    return 'end_turn';
  },
  disk: onDisk(put),
  diskRemove: onDisk((full) => rmSync(full)),
  mixed: async (cx, path) => {
    await cx.client.request(methods.client.fs.writeTextFile, { sessionId: SESSION, path, content: WRITTEN });
    return onDisk(put)(cx, 'src/Direct.txt');
  },
  read: async (cx, path) => {
    const file = await cx.client.request(methods.client.fs.readTextFile, { sessionId: SESSION, path });
    await cx.client.notify(methods.client.session.update, chunk(file.content));
    return 'end_turn';
  },
  wait: () => new Promise((resolve) => (cancelled = resolve)),
  slow: async (cx, ms) => {
    await cx.client.notify(methods.client.session.update, chunk('start'));
    await new Promise((resolve) => setTimeout(resolve, Number(ms)));
    await cx.client.notify(methods.client.session.update, chunk('end'));
    return 'end_turn';
  },
  stream: async (cx, gap) => {
    const pieces = (text) => text.match(/[\s\S]{1,3}/g);
    const pause = () => new Promise((resolve) => setTimeout(resolve, Number(gap ?? 12)));
    for (const piece of pieces('Checking the pricing page before I touch it.')) {
      await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: piece } } });
      await pause();
    }
    for (const piece of pieces(STREAMED_REPLY)) {
      await cx.client.notify(methods.client.session.update, chunk(piece));
      await pause();
    }
    return 'end_turn';
  },
  later: async (cx, ms) => {
    await cx.client.notify(methods.client.session.update, chunk('start'));
    await new Promise((resolve) => setTimeout(resolve, Number(ms)));
    put(join(process.cwd(), 'later.txt'));
    await cx.client.notify(methods.client.session.update, chunk('end'));
    return 'end_turn';
  },
  steps: async (cx, ms) => {
    for (const word of ['one', 'two', 'three']) {
      await cx.client.notify(methods.client.session.update, chunk(word));
      await pause(ms);
      if (cancelNow) {
        break;
      }
    }
    return endOf();
  },
  slowwrite: async (cx, ms) => {
    await announce(cx, 'disk-1', 'w.txt');
    await pause(ms);
    if (!cancelNow) {
      put(join(process.cwd(), 'w.txt'));
    }
    await finish(cx, 'disk-1');
    await cx.client.notify(methods.client.session.update, chunk('after'));
    await pause(ms);
    return endOf();
  },
  subagent: async (cx, ms) => {
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call', toolCallId: 'task-1', title: 'Audit', kind: 'think', status: 'in_progress', rawInput: { description: 'Audit', subagent_type: 'general-purpose' }, _meta: { claudeCode: { toolName: 'Task' } } } });
    await cx.client.notify(methods.client.session.update, chunk('working'));
    await pause(ms);
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'tool_call_update', toolCallId: 'task-1', status: cancelNow ? 'failed' : 'completed' } });
    await cx.client.notify(methods.client.session.update, chunk('joined'));
    await pause(ms);
    return endOf();
  },
  park: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk('parked'));
    return new Promise((resolve) => (cancelled = resolve));
  },
  retune: async (cx) => {
    chosen.effort = 'high';
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'config_option_update', configOptions: configOptions() } });
    return 'end_turn';
  },
  limits: async (cx) => {
    await cx.client.notify('quota/status_update', quotaPools(90));
    return 'end_turn';
  },
  billed: async (cx, ms = 0) => {
    await new Promise((resolve) => setTimeout(resolve, Number(ms)));
    return 'end_turn';
  },
  priced: async (cx, ms = 0) => {
    await new Promise((resolve) => setTimeout(resolve, Number(ms)));
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'usage_update', used: 10, size: 200000, cost: { amount: 0.4, currency: 'USD' } } });
    return 'end_turn';
  },
  usage: async (cx) => {
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'usage_update', used: 53000, size: 200000 } });
    return 'end_turn';
  },
  mcp: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk(JSON.stringify(mcpServers)));
    return 'end_turn';
  },
  dirs: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk(JSON.stringify(directories)));
    return 'end_turn';
  },
  seen: async (cx) => {
    await cx.client.notify(methods.client.session.update, chunk(receivedImages(cx.params.prompt)));
    return 'end_turn';
  },
  review: async (cx) => {
    const images = cx.params.prompt.filter((block) => block.type === 'image').length;
    const answers = {
      ok: '{"verdict":"ok"}',
      issue: `{"verdict":"issue","reason":"Hardcoded value, saw ${images} images","suggestion":"Use the spacing token"}`,
      noise: `Sure, I looked.\n\`\`\`json\n{"verdict":"issue","reason":"Breaks the footer"}\n\`\`\`\nDone.`,
      mumble: 'Looks fine to me'
    };
    await cx.client.notify(methods.client.session.update, chunk(answers[flagValue('verdict') ?? 'ok']));
    return 'end_turn';
  },
  plan: async (cx) => {
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'plan', entries: [{ content: 'step one', priority: 'high', status: 'in_progress' }] } });
    return 'end_turn';
  }
};

const TYPE_NAMES = { 'image/jpeg': 'jpg' };

const receivedImages = (prompt) => {
  const images = prompt.filter((block) => block.type === 'image');
  const types = images.map((block) => TYPE_NAMES[block.mimeType] ?? block.mimeType.split('/')[1]);
  return `Received ${images.length} images (${types.join(', ')})`;
};

const REVIEW_MARK = 'Feega change review.';

const PEER_PREFIX = /^(Reply from|From) [^:]+: /;

const textOf = (prompt) => prompt.map((block) => (block.type === 'text' ? block.text : '')).join('\n');

const CAN_LOAD = process.argv.includes('load');
const CAN_FORK = process.argv.includes('fork');
const FORKED = 'forked-session';
const PROMPT_LOG = process.argv.find((arg) => arg.startsWith('log='))?.slice('log='.length);
const TAKES_IMAGES = process.argv.includes('images');
const TAKES_DIRS = !process.argv.includes('nodirs');
const STEERS = process.argv.includes('steering');
const REFUSES_STEER = process.argv.includes('refuse-steer');
let running = 0;
let mcpServers = [];
let cwd = '';
let directories = [];
const NEEDS_LOGIN = process.argv.includes('login');
const AUTH_REQUIRED = -32000;
let signedIn = !NEEDS_LOGIN;

const flagValue = (name) => process.argv.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);

const dieWith = (message) => {
  process.stderr.write(`${message}\nat C:\\Users\\me\\agent.js:1:1\n`);
  process.exit(1);
};

if (flagValue('crash')) {
  dieWith(flagValue('crash'));
}

if (flagValue('pidfile')) {
  writeFileSync(flagValue('pidfile'), String(process.pid));
}

if (flagValue('envfile')) {
  writeFileSync(flagValue('envfile'), JSON.stringify(process.env));
}

const rewriteOutput = (rewrite) => {
  const write = process.stdout.write.bind(process.stdout);
  process.stdout.write = (chunk, ...rest) => write(rewrite(Buffer.from(chunk).toString()), ...rest);
};

if (process.argv.includes('crlf')) {
  rewriteOutput((text) => text.replace(/\n/g, '\r\n'));
}

if (process.argv.includes('noise')) {
  rewriteOutput((text) => `Loaded cached credentials.\n${text}`);
}

if (flagValue('received')) {
  process.stdin.on('data', (chunk) => appendFileSync(flagValue('received'), chunk));
}

const app = agent({ name: 'fake' })
  .onRequest(methods.agent.initialize, () => ({ protocolVersion: PROTOCOL_VERSION, agentCapabilities: { ...(QUOTA && { quota: {} }), loadSession: CAN_LOAD, sessionCapabilities: { ...(TAKES_DIRS && { additionalDirectories: {} }), ...(CAN_FORK && { fork: {} }) }, mcpCapabilities: { http: true, sse: false }, promptCapabilities: { image: TAKES_IMAGES } }, authMethods: NEEDS_LOGIN ? [{ id: 'fake_login', name: 'Fake login' }] : [], ...(STEERS && { _meta: { steering: { supported: true } } }) }))
  .onRequest('_session/steering', (params) => params, async (cx) => {
    if (running === 0 || REFUSES_STEER) {
      return { outcome: 'promptRequired', reason: 'noRunningTurn' };
    }
    await cx.client.notify(methods.client.session.update, chunk(`steered: ${textOf(cx.params.prompt).split('\n').pop()}`));
    return { outcome: 'injected' };
  })
  .onRequest(methods.agent.authenticate, (cx) => {
    signedIn = cx.params.methodId === 'fake_login';
    const log = flagValue('authlog');
    log && appendFileSync(log, `${cx.params.methodId}\n`);
    return {};
  })
  .onRequest(methods.agent.session.new, (cx) => {
    if (!signedIn) {
      throw new RequestError(AUTH_REQUIRED, 'Authentication required');
    }
    cwd = cx.params.cwd;
    mcpServers = cx.params.mcpServers;
    directories = cx.params.additionalDirectories ?? [];
    if (NO_MODELS) {
      return { sessionId: SESSION, modes: { currentModeId: START_MODE, availableModes: MODES } };
    }
    if (UNCATEGORIZED) {
      return { sessionId: SESSION, modes: { currentModeId: START_MODE, availableModes: MODES }, configOptions: uncategorizedOptions() };
    }
    if (SESSION_MODELS) {
      return { sessionId: SESSION, modes: { currentModeId: START_MODE, availableModes: MODES }, models: sessionModels() };
    }
    return { sessionId: SESSION, modes: { currentModeId: START_MODE, availableModes: MODES }, configOptions: configOptions() };
  })
  .onRequest(methods.agent.session.load, async (cx) => {
    mcpServers = cx.params.mcpServers;
    directories = cx.params.additionalDirectories ?? [];
    await cx.client.notify(methods.client.session.update, chunk('replayed history'));
    if (NO_MODELS) {
      return { sessionId: SESSION, modes: { currentModeId: START_MODE, availableModes: MODES } };
    }
    if (UNCATEGORIZED) {
      return { sessionId: SESSION, modes: { currentModeId: START_MODE, availableModes: MODES }, configOptions: uncategorizedOptions() };
    }
    if (SESSION_MODELS) {
      return { modes: { currentModeId: 'plan', availableModes: MODES }, models: sessionModels() };
    }
    return { modes: { currentModeId: 'plan', availableModes: MODES }, configOptions: configOptions() };
  })
  .onRequest('quota/status', (params) => params, () => quotaPools(41))
  .onRequest('session/fork', (params) => params, async (cx) => {
    mcpServers = cx.params.mcpServers;
    directories = cx.params.additionalDirectories ?? [];
    await cx.client.notify(methods.client.session.update, chunk('replayed history'));
    return { sessionId: FORKED, modes: { currentModeId: 'plan', availableModes: MODES }, configOptions: configOptions() };
  })
  .onRequest(methods.agent.session.setMode, async (cx) => {
    await cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: { sessionUpdate: 'current_mode_update', currentModeId: cx.params.modeId } });
    return {};
  })
  .onRequest('session/set_model', (params) => params, (cx) => {
    chosen.model = cx.params.modelId;
    return {};
  })
  .onRequest(methods.agent.session.setConfigOption, (cx) => {
    if (cx.params.value === process.env.FAKE_FAIL_MODEL) {
      throw new RequestError(-32603, `Cannot switch to ${cx.params.value}`);
    }
    chosen[cx.params.configId] = cx.params.value;
    return { configOptions: configOptions() };
  })
  .onRequest(methods.agent.session.prompt, async (cx) => {
    if (flagValue('kill')) {
      process.kill(process.pid, flagValue('kill'));
    }
    if (flagValue('die')) {
      dieWith(flagValue('die'));
    }
    if (flagValue('reject') === chosen.model) {
      await cx.client.notify(methods.client.session.update, chunk(`The '${chosen.model}' model is not supported when using Codex with a ChatGPT account.`));
      return { stopReason: 'end_turn' };
    }
    if (PROMPT_LOG) {
      appendFileSync(PROMPT_LOG, `${JSON.stringify(cx.params.prompt)}\n`);
    }
    const text = textOf(cx.params.prompt);
    const [name, arg] = text.split('\n').pop().replace(PEER_PREFIX, '').split(' ');
    const handler = text.includes(REVIEW_MARK) ? handlers.review : (handlers[name] ?? handlers.hello);
    running += 1;
    cancelNow = false;
    try {
      const stopReason = await handler(cx, arg);

      return name === 'billed' ? { stopReason, ...BILL } : { stopReason };
    } finally {
      running -= 1;
    }
  })
  .onNotification(methods.agent.session.cancel, () => {
    cancelNow = true;
    wakeOnCancel?.();
    cancelled?.('cancelled');
  });

app.connect(ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)));
