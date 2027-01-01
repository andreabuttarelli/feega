vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

const sent = vi.hoisted(() => [] as { kind: string; [key: string]: unknown }[]);

vi.mock('./host', async (original) => ({ ...(await original<typeof import('./host')>()), toHost: (message: { kind: string }) => void sent.push(message) }));

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, ToView } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import { RefType } from '../git-ref';
import AiPanel from './AiPanel.svelte';
import RefCard from './RefCard.svelte';
import { ai } from './ai-state.svelte';
import { refsHeard } from './git-refs.svelte';

let mounted: ReturnType<typeof mount>[] = [];
let cardRoot: ReturnType<typeof mount> | null = null;

const open = (chats = 1) => {
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = AiState.Ready;
  ai.items = [
    { kind: ItemKind.User, text: 'check #123 <img src=x onerror=alert(1)> and #1', context: null },
    { kind: ItemKind.Agent, text: 'I fixed `main` in 9d68d06201 but #1 is something else <script>alert(2)</script>' }
  ];
  mounted = Array.from({ length: chats }, () => mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null } }));
  cardRoot = mount(RefCard, { target: document.body });
  flushSync();
};

const found = { '#123': { type: RefType.Pull, title: 'Fix login' }, main: { type: RefType.Branch, title: null }, '9d68d06201': { type: RefType.Commit, title: null }, '#1': null };

const card = (fork: string | null) => ({ token: '#123', type: RefType.Pull, title: 'Fix login', state: 'OPEN', author: 'ana', files: ['src/a.ts'], url: 'https://github.com/acme/site/pull/123', fork });

afterEach(() => {
  mounted.forEach((one) => unmount(one));
  mounted = [];
  cardRoot && unmount(cardRoot);
  cardRoot = null;
  document.body.innerHTML = '';
  ai.items = [];
  ai.agent = null;
  ai.agents = [];
  sent.length = 0;
  vi.useRealTimers();
});

describe('references in the chat', () => {
  it('asks the host once, batched, after typing and streaming go quiet', async () => {
    vi.useFakeTimers();
    open();
    await vi.advanceTimersByTimeAsync(600);

    const asked = sent.filter((message) => message.kind === ToHost.GitRefs);

    expect(asked).toHaveLength(1);
    expect([...(asked[0].tokens as string[])].sort()).toEqual(['#1', '#123', '9d68d06201', 'main'].sort());
  });

  it('turns what exists into chips in both messages and leaves the rest as text, with nothing injected', () => {
    open();
    refsHeard({ kind: ToView.GitRefs, found } as never);
    flushSync();

    expect(document.querySelector('.user .ref-chip[data-ref="#123"]')).not.toBeNull();
    expect(document.querySelectorAll('.agent .ref-chip')).toHaveLength(2);
    expect(document.body.textContent).toContain('#1 is something else');
    expect(document.querySelector('.user img')).toBeNull();
    expect(document.querySelector('.agent script')).toBeNull();
  });

  it('opens a card with the details and a link to GitHub', () => {
    open();
    refsHeard({ kind: ToView.GitRefs, found } as never);
    flushSync();
    (document.querySelector('.user .ref-chip') as HTMLElement).click();
    flushSync();

    expect(sent.some((message) => message.kind === ToHost.GitRefCard && message.token === '#123')).toBe(true);

    refsHeard({ kind: ToView.GitRefCard, token: '#123', card: card(null) } as never);
    flushSync();

    expect(document.querySelector('[data-testid=ref-title]')?.textContent).toBe('Fix login');
    expect(document.querySelector('[data-testid=ref-author]')?.textContent).toContain('ana');
    expect(document.querySelector('[data-testid=ref-files]')?.textContent).toContain('src/a.ts');
    expect(document.querySelector<HTMLAnchorElement>('[data-testid=ref-github]')?.href).toBe('https://github.com/acme/site/pull/123');
  });

  it('opens one card with two chats open and keeps it when one closes', () => {
    open(2);
    refsHeard({ kind: ToView.GitRefs, found } as never);
    flushSync();
    (document.querySelectorAll('.user .ref-chip')[1] as HTMLElement).click();
    refsHeard({ kind: ToView.GitRefCard, token: '#123', card: card(null) } as never);
    flushSync();

    expect(document.querySelectorAll('[data-testid=ref-card]').length).toBe(1);

    unmount(mounted.pop()!);
    flushSync();

    expect(document.querySelectorAll('[data-testid=ref-card]').length).toBe(1);
  });

  it('asks before showing a pull request from a fork, and says why', () => {
    open();
    refsHeard({ kind: ToView.GitRefs, found } as never);
    flushSync();
    (document.querySelector('.user .ref-chip') as HTMLElement).click();
    refsHeard({ kind: ToView.GitRefCard, token: '#123', card: card('mallory') } as never);
    flushSync();
    (document.querySelector('[data-testid=ref-see]') as HTMLButtonElement).click();
    flushSync();

    expect(document.querySelector('[data-testid=ref-confirm]')?.textContent).toContain('runs their code');
    expect(sent.some((message) => message.kind === ToHost.GitRefSee)).toBe(false);

    (document.querySelector('[data-testid=ref-see]') as HTMLButtonElement).click();
    flushSync();

    expect(sent.find((message) => message.kind === ToHost.GitRefSee)).toMatchObject({ token: '#123', confirmed: true });
  });

  it('shows a normal pull request without asking', () => {
    open();
    refsHeard({ kind: ToView.GitRefs, found } as never);
    flushSync();
    (document.querySelector('.user .ref-chip') as HTMLElement).click();
    refsHeard({ kind: ToView.GitRefCard, token: '#123', card: card(null) } as never);
    flushSync();
    (document.querySelector('[data-testid=ref-see]') as HTMLButtonElement).click();

    expect(sent.find((message) => message.kind === ToHost.GitRefSee)).toMatchObject({ confirmed: false });
  });

  it('escapes what a card says', () => {
    open();
    refsHeard({ kind: ToView.GitRefs, found } as never);
    flushSync();
    (document.querySelector('.user .ref-chip') as HTMLElement).click();
    refsHeard({ kind: ToView.GitRefCard, token: '#123', card: { ...card(null), title: '<img src=x onerror=alert(3)>', author: '<b>x</b>', files: ['<script>y</script>'], url: 'javascript:alert(4)' } } as never);
    flushSync();

    expect(document.querySelector('[data-testid=ref-card] img')).toBeNull();
    expect(document.querySelector('[data-testid=ref-card] script')).toBeNull();
    expect(document.querySelector('[data-testid=ref-card] b')).toBeNull();
    expect(document.querySelector('[data-testid=ref-github]')).toBeNull();
  });
});
