import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { agent, methods, ndJsonStream, PROTOCOL_VERSION } from '@agentclientprotocol/sdk';

const SESSION = 'np-session';
const FAIL = process.env.FAKE_NP_FAIL ?? '';

const LOOKS = {
  clean: { name: 'Clean', mood: 'white, one sans, thin lines', brand: 'Bakery', palette: { page: '#ffffff', surface: '#ffffff', ink: '#0a0a0a', muted: '#737373', accent: '#171717', onAccent: '#fafafa', line: '#e5e5e5', spot: '#004dff' }, display: 'Geist', body: 'Geist', displayWeight: 600, displayTracking: '-0.04em', displayCase: 'none', radius: 8, layout: 'poster', density: 'regular', scale: 'regular' },
  one: { name: 'Paper', mood: 'warm paper, one serif', brand: 'Bakery', palette: { page: '#f6f1e7', surface: '#fffaf0', ink: '#1b1712', muted: '#6b6256', accent: '#b4441f', onAccent: '#ffffff', line: '#ded5c4', spot: '#b4441f' }, display: 'Fraunces', body: 'DM Sans', displayWeight: 600, displayTracking: '-0.03em', displayCase: 'none', radius: 14, layout: 'poster', density: 'roomy', scale: 'large' },
  two: { name: 'Night', mood: 'dark, loud type', brand: 'Bakery', palette: { page: '#0c0d12', surface: '#16181f', ink: '#f1efe9', muted: '#9a9da8', accent: '#2255cc', onAccent: '#ffffff', line: '#2a2d37', spot: '#2255cc' }, display: 'Syne', body: 'Inter Tight', displayWeight: 700, displayTracking: '-0.02em', displayCase: 'none', radius: 4, layout: 'glow', density: 'compact', scale: 'small' }
};

const COPY = {
  headline: 'Orders, baked and counted.',
  lede: 'Everything to bake, pack and deliver today.',
  button: 'New order',
  section: 'Right now',
  nav: ['Orders', 'Menu', 'Reports'],
  items: [
    { title: '48 orders', line: '12 to bake before 6 am' },
    { title: '1,240 euro', line: 'Sales so far today' },
    { title: '7 deliveries', line: 'Next one leaves at 9:30' }
  ],
  table: { head: ['Order', 'Customer', 'Total'], rows: [['#1042', 'Lena', '38 euro'], ['#1041', 'Marco', '112 euro'], ['#1040', 'Ines', '24 euro'], ['#1039', 'Tom', '67 euro']] }
};

const textOf = (prompt) => prompt.map((block) => (block.type === 'text' ? block.text : '')).join('\n');

const lookFor = (text) => (text.includes('Brief: Clean') ? 'clean' : text.includes('Direction one') ? 'one' : 'two');

const pageOf = (text) => /(\S+) already holds the page/.exec(text)?.[1] ?? 'src/App.tsx';

const HEADLINE = '<h1 className="pg-headline"';

const extended = (source) => source.replace(HEADLINE, `<h1 data-testid="np-headline" className="pg-headline"`);

const update = (cx, body) => cx.client.notify(methods.client.session.update, { sessionId: SESSION, update: body });

const say = (cx, text) => update(cx, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });

const buildPage = async (cx, text) => {
  const path = pageOf(text);
  const full = join(process.cwd(), path);
  await update(cx, { sessionUpdate: 'tool_call', toolCallId: 'page-1', title: `Edit ${path}`, kind: 'edit', status: 'in_progress', locations: [{ path: full }] });
  await new Promise((resolve) => setTimeout(resolve, Number(process.env.FAKE_NP_BUILD_DELAY_MS ?? 0)));
  writeFileSync(full, extended(readFileSync(full, 'utf8')));
  await update(cx, { sessionUpdate: 'tool_call_update', toolCallId: 'page-1', status: 'completed' });
  await say(cx, 'Built the first page with your design system.\n\nNext: add the order detail page.');
};

const looks = async (cx, text) => {
  await new Promise((resolve) => setTimeout(resolve, Number(process.env.FAKE_NP_DELAY_MS ?? 0)));
  const which = lookFor(text);
  if (FAIL === 'all' || FAIL === which) {
    process.stderr.write('fake agent: asked to fail\n');
    process.exit(1);
  }
  await say(cx, JSON.stringify({ ...LOOKS[which], ...COPY }));
};

const app = agent({ name: 'np-fake' })
  .onRequest(methods.agent.initialize, () => ({ protocolVersion: PROTOCOL_VERSION, agentCapabilities: { loadSession: false, mcpCapabilities: { http: true, sse: false }, promptCapabilities: { image: false } }, authMethods: [] }))
  .onRequest(methods.agent.session.new, () => ({ sessionId: SESSION, modes: { currentModeId: 'acceptEdits', availableModes: [{ id: 'acceptEdits', name: 'Accept edits', description: '' }] }, configOptions: [] }))
  .onRequest(methods.agent.session.setMode, () => ({}))
  .onRequest(methods.agent.session.prompt, async (cx) => {
    const text = textOf(cx.params.prompt);
    await (text.includes('already holds the page') ? buildPage(cx, text) : looks(cx, text));

    return { stopReason: 'end_turn' };
  })
  .onNotification(methods.agent.session.cancel, () => undefined);

app.connect(ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)));
