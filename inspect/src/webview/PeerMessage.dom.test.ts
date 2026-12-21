import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { PeerKind } from '../host/ai/transcript';
import PeerMessage from './PeerMessage.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const panelWith = (peer: PeerKind, text: string, open = true, extra: { chat?: string; onopen?: (chat: string) => void } = {}) => {
  mounted = mount(PeerMessage, { target: document.body, props: { from: { slug: 'ui-polisher', name: 'UI Polisher', provider: 'claude', chat: extra.chat }, peer, text, open, onopen: extra.onopen } });
  flushSync();

  return document.querySelector('[data-testid="ai-peer"]') as HTMLElement;
};

describe('a message from another agent', () => {
  it('shows who sent it, with their avatar, and what they said', () => {
    const bubble = panelWith(PeerKind.Message, 'Please tighten the hero copy');

    expect(bubble.textContent).toContain('UI Polisher sent a message');
    expect(bubble.textContent).toContain('Please tighten the hero copy');
    expect(bubble.querySelector('[data-testid="agent-avatar"]')).not.toBeNull();
  });

  it('says reply when it answers a message of this agent', () => {
    const bubble = panelWith(PeerKind.Reply, 'Done, two lines shorter');

    expect(bubble.textContent).toContain('UI Polisher replied');
  });

  it('is not drawn as something the user typed', () => {
    panelWith(PeerKind.Message, 'hello');

    expect(document.querySelector('.user')).toBeNull();
  });

  it('starts as one line with an avatar and a chevron, the text hidden', () => {
    const bubble = panelWith(PeerKind.Message, 'Please tighten the hero copy', false);

    expect(bubble.textContent).toContain('UI Polisher sent a message');
    expect(bubble.textContent).not.toContain('Please tighten');
    expect(bubble.querySelector('[data-testid="agent-avatar"]')).not.toBeNull();
    expect(bubble.querySelector('[data-testid="ai-peer-toggle"]')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('expands on click and collapses on the next click', () => {
    const bubble = panelWith(PeerKind.Reply, 'Done, two lines shorter', false);
    const toggle = bubble.querySelector('[data-testid="ai-peer-toggle"]') as HTMLButtonElement;

    toggle.click();
    flushSync();
    expect(bubble.textContent).toContain('Done, two lines shorter');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    toggle.click();
    flushSync();
    expect(bubble.textContent).not.toContain('Done, two lines shorter');
  });

  it('starts expanded when told to, as at the Full level', () => {
    const bubble = panelWith(PeerKind.Message, 'Open from the start', true);

    expect(bubble.textContent).toContain('Open from the start');
  });

  it('shows the sender avatar without the provider badge', () => {
    const bubble = panelWith(PeerKind.Message, 'Please tighten the hero copy');

    expect(bubble.querySelector('[data-testid="agent-avatar"]')).not.toBeNull();
    expect(bubble.querySelector('[data-testid="provider-badge"]')).toBeNull();
  });

  it('shows the expanded text centred and in quotes', () => {
    const bubble = panelWith(PeerKind.Message, 'Please tighten the hero copy');
    const text = bubble.querySelector('p') as HTMLElement;

    expect(text.textContent).toBe('\u201cPlease tighten the hero copy\u201d');
  });

  it('offers a chip to open the run that sent it, when it came from a delegated run', () => {
    const opened: string[] = [];
    const bubble = panelWith(PeerKind.Reply, 'Footer audited', true, { chat: 'chat-7', onopen: (chat) => opened.push(chat) });

    (bubble.querySelector('[data-testid="ai-peer-run"]') as HTMLButtonElement).click();

    expect(opened).toEqual(['chat-7']);
  });

  it('has no run chip for a teammate', () => {
    const bubble = panelWith(PeerKind.Reply, 'Done');

    expect(bubble.querySelector('[data-testid="ai-peer-run"]')).toBeNull();
  });
});
