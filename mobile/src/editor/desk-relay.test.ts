import { describe, expect, it } from 'vitest';
import { deskRelay } from './desk-relay';

const rig = (saved = new Map<string, string>()) => {
  const said: object[] = [];
  const injected: string[] = [];
  let hear: (message: { kind: string }) => void = () => undefined;
  let tapped = true;
  const relay = deskRelay({ say: (message) => void said.push(message), tap: (handle) => ((hear = handle), () => void (tapped = false)) }, (script) => void injected.push(script), { read: (chat) => saved.get(chat) ?? null, write: (chat, text) => void saved.set(chat, text) });

  return { relay, said, injected, hear: (message: { kind: string }) => hear(message), tapped: () => tapped };
};

describe('the owner link lent to the panel', () => {
  it('tells the panel it is linked', () => {
    expect(rig().injected).toEqual([expect.stringContaining('desk-linked')]);
  });

  it('carries only sidebar and chat messages to the computer', () => {
    const { relay, said } = rig();

    relay.said(JSON.stringify({ kind: 'ai-open', chat: 'c' }));
    relay.said(JSON.stringify({ kind: 'desk-watch' }));
    relay.said(JSON.stringify({ kind: 'phone-unpair' }));
    relay.said(JSON.stringify({ kind: 'owner-enroll' }));
    relay.said('{');
    relay.said('null');

    expect(said).toEqual([{ kind: 'ai-open', chat: 'c' }, { kind: 'desk-watch' }]);
  });

  it('gives the panel what the computer says about the sidebar and chats, until closed', () => {
    const { relay, injected, hear, tapped } = rig();
    injected.length = 0;

    hear({ kind: 'desk-state' });
    hear({ kind: 'phone-pong' });
    relay.close();

    expect(injected).toEqual([expect.stringContaining('desk-state')]);
    expect(tapped()).toBe(false);
  });

  it('shows a chat it saw before without waiting for the computer', () => {
    const saved = new Map<string, string>();
    rig(saved).hear({ kind: 'ai-chat', chat: 'c', state: 'busy', items: [{ kind: 'agent', text: 'done' }] } as never);

    const later = rig(saved);
    later.injected.length = 0;
    later.relay.said(JSON.stringify({ kind: 'ai-open', chat: 'c', request: 'request-9' }));

    expect(later.injected).toEqual([expect.stringContaining('done')]);
    expect(later.injected[0]).not.toContain('busy');
    expect(later.injected[0]).toContain('request-9');
    expect(later.said).toEqual([{ kind: 'ai-open', chat: 'c', request: 'request-9' }]);
  });
});

describe('the panel with the computer off', () => {
  it('still shows a chat it saw before', () => {
    const injected: string[] = [];
    const last = JSON.stringify({ kind: 'ai-chat', chat: 'c', state: 'idle', items: [{ kind: 'agent', text: 'done' }] });
    const relay = deskRelay(null, (script) => void injected.push(script), { read: () => last, write: () => undefined });

    relay.said(JSON.stringify({ kind: 'ai-open', chat: 'c', request: 'request-2' }));
    relay.close();

    expect(injected).toEqual([expect.stringContaining('request-2')]);
  });
});
