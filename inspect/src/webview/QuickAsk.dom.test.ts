import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { AcpId } from '../host/ai/acp-agents';
import { aiChat } from '../host/ai/ai-chat';
import { openAcpAgent } from '../host/ai/acp-session';
import { imageStore } from '../host/ai/image-store';
import { Policy } from '../host/ai/permission-policy';
import { ItemKind } from '../host/ai/transcript';
import { agentContexts, type AgentView } from './agent-context';
import { ai, aiHeard } from './ai-state.svelte';
import { QUICK_ASK_PLACEHOLDER } from './quick-ask';
import QuickAsk from './QuickAsk.svelte';
import QuickAskRunning from './QuickAskRunning.svelte';
import { quickAsk } from './quick-ask-state.svelte';

const FAKE = resolve(process.cwd(), 'inspect/src/host/ai/fake-acp-agent.mjs');
const WAIT_MS = 5000;
const VIEW: AgentView = { route: '/pricing', width: 1280 };

const pickAt = (file: string, line: number, tag: string, classes: string) =>
  ({ source: { file, line, col: 3 }, component: null, tag, rect: { x: 100, y: 200, width: 80, height: 40 }, styles: {}, classes, rem: 16, viewport: 1280, ownText: false, inlineText: false, elements: 1, instances: 1, instanceIndex: 0 }) as never;

const CARD = { ...pickAt('src/Card.svelte', 12, 'div', 'card'), rendered: 'Starter One project' } as never;
const OTHER = { ...pickAt('src/Card.svelte', 40, 'div', 'card wide'), rendered: 'Studio Unlimited projects' } as never;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function realHost(installed: boolean) {
  const root = mkdtempSync(join(tmpdir(), 'quick-ask-'));
  writeFileSync(join(root, 'a.txt'), 'x');
  const sent: ViewMessage[] = [];
  let stored: never[] = [];
  let clock = 1000;
  let ids = 0;
  const host = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => installed && p === '/bin/opencode', appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps),
    confirm: async () => true,
    where: () => 'project: /work/app',
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [] }) },
    post: (message) => (sent.push(message), aiHeard(message)),
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records as never[]) },
    now: () => ++clock,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: 1024 * 1024 }),
    mcp: () => []
  });
  const tohost = vi.fn((message: HostMessage) => {
    const routes: Partial<Record<ToHost, () => unknown>> = {
      [ToHost.AiList]: () => host.list(),
      [ToHost.AiStart]: () => void host.start((message as { agent: AcpId }).agent),
      [ToHost.AiSend]: () => void host.send((message as { text: string }).text, (message as { context: string | null }).context),
      [ToHost.AiOpen]: () => host.open((message as { chat: string }).chat)
    };
    routes[message.kind]?.();
  });

  return { host, tohost, sent };
}

let mounted: ReturnType<typeof mount> | null = null;
let mountedChip: ReturnType<typeof mount> | null = null;

type Setup = { rects?: boolean; hidden?: boolean; context?: string | null; installed?: boolean; selection?: string; real?: ReturnType<typeof realHost> };

function show({ rects = true, hidden = false, context, installed = true, selection = 'a', real = realHost(installed) }: Setup = {}) {
  mounted && unmount(mounted);
  mountedChip && unmount(mountedChip);
  const on = { oncopy: vi.fn(), onnote: vi.fn(), onopenchat: vi.fn() };
  mounted = mount(QuickAsk, {
    target: document.body,
    props: { rect: rects ? { x: 100, y: 200, width: 80, height: 40 } : null, scale: 1, hidden, selection, focusTick: 1, context: context === undefined ? agentContexts([CARD], VIEW) : context, tohost: real.tohost, ...on }
  });
  mountedChip = mount(QuickAskRunning, { target: document.body, props: { tohost: real.tohost, onopenchat: on.onopenchat } });
  flushSync();

  return { ...real, ...on };
}

const field = () => document.querySelector('[data-testid="quick-ask-input"]') as HTMLTextAreaElement | null;
const chip = () => document.querySelector('[data-testid="quick-ask-running"]') as HTMLElement | null;

const typeIn = (text: string) => {
  const input = field()!;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};

const press = (key: string, init: KeyboardEventInit = {}) => {
  field()!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  flushSync();
};

const echoed = () => ai.items.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : [])).join('');

beforeEach(() => {
  Object.assign(ai, { agents: [], state: AiState.Idle, agent: null, items: [], chats: [], chat: null, listed: false });
  quickAsk.thread = null;
});

afterEach(() => {
  mounted && unmount(mounted);
  mountedChip && unmount(mountedChip);
  mounted = null;
  mountedChip = null;
  document.body.innerHTML = '';
});

describe('quick ask field', () => {
  it('stays hidden on a selection until it is asked for', () => {
    mounted = mount(QuickAsk, { target: document.body, props: { rect: { x: 100, y: 200, width: 80, height: 40 }, scale: 1, hidden: false, selection: 'a', focusTick: 0, context: null, tohost: vi.fn(), oncopy: vi.fn(), onnote: vi.fn() } });
    flushSync();

    expect(field()).toBeNull();
  });

  it('starts the chat with the agent chosen in the pill', async () => {
    const defs = [{ slug: 'ui-polisher', name: 'UI Polisher', role: '', provider: 'opencode', instructions: '' }, { slug: 'copy-editor', name: 'Copy Editor', role: '', provider: 'opencode', instructions: '' }];
    const real = realHost(true);
    mounted = mount(QuickAsk, { target: document.body, props: { rect: { x: 100, y: 200, width: 80, height: 40 }, scale: 1, hidden: false, selection: 'a', focusTick: 1, defs, slug: 'copy-editor', context: null, tohost: real.tohost, oncopy: vi.fn(), onnote: vi.fn() } });
    flushSync();
    expect(document.querySelector('[data-testid="quick-ask-agent"]')).not.toBeNull();

    typeIn('shorten this');
    press('Enter');

    expect(real.tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, slug: 'copy-editor' }));
  });

  it('shows near a selection with the agent prompt', () => {
    show();

    expect(field()).not.toBeNull();
    expect(field()!.placeholder).toBe(QUICK_ASK_PLACEHOLDER);
  });

  it('keeps the running chip out of the page layer', async () => {
    show();
    typeIn('write a.txt');

    press('Enter');
    await eventually(() => chip() !== null);

    expect(chip()!.closest('[data-testid="quick-ask"]')).toBeNull();
    expect(document.querySelector('.layer')!.contains(chip())).toBe(false);
  });

  it('never covers the breadcrumb label of the selection', async () => {
    const host = document.createElement('div');
    const label = document.createElement('div');
    label.className = 'picked';
    label.innerHTML = '<span class="tags"></span>';
    host.append(label);
    document.body.append(host);
    const LABEL_TOP = 182;
    label.querySelector('.tags')!.getBoundingClientRect = () => ({ top: LABEL_TOP, bottom: LABEL_TOP + 18, left: 0, right: 100, width: 100, height: 18, x: 0, y: LABEL_TOP, toJSON: () => ({}) });
    mounted && unmount(mounted);
    const real = realHost(true);
    mounted = mount(QuickAsk, { target: host, props: { rect: { x: 100, y: 200, width: 80, height: 40 }, scale: 1, hidden: false, selection: 'a', focusTick: 1, context: null, tohost: real.tohost, oncopy: vi.fn(), onnote: vi.fn() } });
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, 0));
    flushSync();

    const style = document.querySelector('[data-testid="quick-ask"]')!.getAttribute('style')!;
    const top = Number(/--top:\s*(-?[\d.]+)px/.exec(style)![1]);
    const PILL_HEIGHT = 40;

    expect(top + PILL_HEIGHT).toBeLessThanOrEqual(LABEL_TOP - 8);
  });

  it('sits above the selection, or below it when there is no room', () => {
    show();

    expect(document.querySelector('[data-testid="quick-ask"]')!.getAttribute('data-side')).toBe('above');
  });

  it('is gone when nothing is selected', () => {
    show({ rects: false });

    expect(field()).toBeNull();
  });

  it('is gone during a pan, a zoom or an inline text edit', () => {
    show({ hidden: true });

    expect(field()).toBeNull();
  });

  it('closes on Escape and returns with a new selection', () => {
    show();
    typeIn('half a thought');

    press('Escape');

    expect(field()).toBeNull();
  });

  it('keeps a new line for Shift+Enter', () => {
    const t = show();
    typeIn('one');

    press('Enter', { shiftKey: true });

    expect(t.tohost).not.toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart }));
    expect(field()).not.toBeNull();
  });

  it('does not take focus when it appears', () => {
    show();

    expect(document.activeElement).not.toBe(field());
  });
});

describe('quick ask send button', () => {
  const send = () => document.querySelector('[data-testid="quick-ask-send"]') as HTMLButtonElement;

  it('is disabled while the field is empty', () => {
    show();

    expect(send().disabled).toBe(true);
    typeIn('   ');
    expect(send().disabled).toBe(true);
    typeIn('hello');
    expect(send().disabled).toBe(false);
  });

  it('sends on click like Enter does', async () => {
    const t = show();
    typeIn('echo by click');

    send().click();
    await eventually(() => echoed().includes('by click'));

    expect(t.tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart }));
    expect(field()).toBeNull();
  });
});

describe('quick ask starts a thread', () => {
  it('starts a new agent thread whose first message carries the instruction and the selection', async () => {
    const t = show();
    typeIn('echo same height');

    press('Enter');
    await eventually(() => echoed().includes('same height'));

    expect(t.tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, agent: AcpId.OpenCode }));
    expect(echoed()).toContain('source: src/Card.svelte:12:3');
    expect(echoed()).toContain('selector: div.card');
    expect(echoed()).toContain('text: "Starter One project"');
    expect(echoed()).toContain('page: /pricing');
    expect(echoed()).toContain('preview: 1280px');
    expect(field()).toBeNull();
  });

  it('carries every element of a multi selection', async () => {
    const t = show({ context: agentContexts([CARD, OTHER], VIEW) });
    typeIn('echo make these cards the same height');

    press('Enter');
    await eventually(() => echoed().includes('same height'));

    expect(echoed()).toContain('Feega selection: 2 elements');
    expect(echoed()).toContain('1. source: src/Card.svelte:12:3');
    expect(echoed()).toContain('2. source: src/Card.svelte:40:3');
    expect(echoed()).toContain('text: "Studio Unlimited projects"');
  });

  it('opens a thread of its own beside the ones already there', async () => {
    const real = realHost(true);
    show({ real });
    typeIn('echo first');
    press('Enter');
    await eventually(() => echoed().includes('first'));
    const firstChat = ai.chat;

    show({ real, selection: 'b' });
    typeIn('echo second');
    press('Enter');
    await eventually(() => echoed().includes('second'));

    expect(ai.chat).not.toBe(firstChat);
    expect(ai.chats.map((chat) => chat.id)).toContain(firstChat);
    expect(echoed()).not.toContain('first');
  });

  it('shows a running chip that opens the chat', async () => {
    const t = show();
    typeIn('write a.txt');

    press('Enter');
    await eventually(() => chip() !== null);
    chip()!.click();

    expect(t.onopenchat).toHaveBeenCalled();
    expect(t.tohost).toHaveBeenCalledWith({ kind: ToHost.AiOpen, chat: ai.chat });
  });
});

describe('quick ask without an agent', () => {
  it('copies the prompt and the selection and says so', async () => {
    const t = show({ installed: false });
    await eventually(() => ai.listed);
    typeIn('make these cards the same height');

    press('Enter');

    expect(t.oncopy).toHaveBeenCalledWith(expect.stringContaining('make these cards the same height'));
    expect(t.oncopy).toHaveBeenCalledWith(expect.stringContaining('source: src/Card.svelte:12:3'));
    expect(t.onnote).toHaveBeenCalled();
    expect(t.tohost).not.toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart }));
  });
});
