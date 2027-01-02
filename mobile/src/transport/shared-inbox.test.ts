import { expect, it } from 'vitest';
import { HostTransport, type HostLink } from './host';
import { Hub } from './hub';
import { OfflineTransport, remembering, Snapshots } from './offline';
import { TrailTransport } from './trail-transport';
import { trailsOf } from './trails';
import { InboxMark } from './types';

const NOTE = { id: 'note:n1', agent: 'designer', title: 'Which one?', at: 5, chat: 'c1', preview: { kind: 'offer', body: 'Two.', answers: ['Short'] } };

const computer = () => {
  const sent: any[] = [];
  const handlers = new Set<(message: any) => void>();
  const hear = (message: any) => [...handlers].forEach((handle) => handle(message));
  const state = { cards: [NOTE], marks: { seen: [] as string[], later: [] as string[] } };
  const answers: Record<string, () => void> = {
    'proposals-list': () => hear({ kind: 'proposals', proposals: [] }),
    'ai-list': () => hear({ kind: 'agent-runs', runs: [] }),
    'swipes-list': () => hear({ kind: 'swipes', ...state })
  };
  const link: HostLink = {
    send: (message: any) => (sent.push(message), void queueMicrotask(() => answers[message.kind]?.())),
    listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)),
    closed: () => () => undefined
  };

  return { link, sent, hear, state };
};

const shelf = () => {
  const files = new Map<string, string>();

  return { load: async (name: string) => files.get(name) ?? null, save: async (name: string, text: string) => (files.set(name, text), text.length), remove: async (name: string) => void files.delete(name), clear: async () => files.clear() };
};

const phone = async () => {
  const mac = computer();
  const snapshots = await Snapshots.open(shelf());
  const hub = new Hub([{ id: 'mac', label: 'Mac', transport: remembering(new HostTransport(mac.link), snapshots) }]);
  const transport = new TrailTransport(hub, await trailsOf({ load: async () => null, save: async () => undefined } as never));

  return { mac, snapshots, transport };
};

it('hears a new request the moment the computer shows it, and only when something changed', async () => {
  const { mac, transport } = await phone();
  let moves = 0;
  const stop = transport.watchProposals(() => (moves += 1));

  mac.hear({ kind: 'swipes', ...mac.state });
  mac.hear({ kind: 'swipes', ...mac.state });
  expect(moves).toBe(1);

  mac.hear({ kind: 'swipes', cards: [], marks: mac.state.marks });
  expect(moves).toBe(2);

  stop();
  mac.hear({ kind: 'swipes', ...mac.state });
  expect(moves).toBe(2);
});

it('shares Later with the computer that owns the request', async () => {
  const { mac, transport } = await phone();
  expect((await transport.proposals())[0]).toMatchObject({ id: 'mac|note:n1' });
  await transport.mark(['mac|note:n1'], InboxMark.Later);
  expect(mac.sent.at(-1)).toEqual({ kind: 'inbox-mark', ids: ['note:n1'], mark: 'later' });

  mac.state.marks.later = ['note:n1'];
  expect((await transport.proposals())[0].later).toBe(true);
});

it('keeps showing the requests of a computer that sleeps, naming it', async () => {
  const { snapshots, transport } = await phone();
  await transport.proposals();
  const asleep = new Hub([{ id: 'mac', label: 'Mac', reachable: false, transport: new OfflineTransport(snapshots, null) }]);

  expect(await asleep.proposals()).toMatchObject([{ id: 'mac|note:n1', away: 'Mac' }]);
});
