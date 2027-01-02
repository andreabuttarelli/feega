import { describe, expect, it } from 'vitest';
import { deskRelay } from './desk-relay';

const rig = () => {
  const said: object[] = [];
  const injected: string[] = [];
  let hear: (message: { kind: string }) => void = () => undefined;
  let tapped = true;
  const relay = deskRelay({ say: (message) => void said.push(message), tap: (handle) => ((hear = handle), () => void (tapped = false)) }, (script) => void injected.push(script));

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
});
