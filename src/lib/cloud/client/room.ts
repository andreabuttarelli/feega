import type { AskArgs, AskKind } from '../../../../packages/share-protocol/src/ask';
import { viewOf, type ViewState } from '../../../../packages/share-protocol/src/view';
import { avatarUrlOf } from '$lib/profile/identity';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';

export enum RoomRole {
  Editor = 'editor',
  Computer = 'computer'
}

enum Broadcast {
  Write = 'write',
  Sync = 'sync',
  Ask = 'ask',
  Answer = 'answer'
}

export type RoomTicket = { id: string; channel: string; name: string; avatar?: string; role: RoomRole; realtime: { url: string; key: string }; token: string };

type Presence = { name?: string; avatar?: string; role?: RoomRole; joinedAt?: number; selection?: string; view?: unknown };

export type Peer = { userId: string; name: string; avatar?: string; role: RoomRole; selection: string | undefined; view?: ViewState };

export type FromRoom =
  | { kind: 'peers'; self: string; peers: Peer[] }
  | { kind: 'write'; from: string; path: string; content: string }
  | { kind: 'sync'; from: string }
  | { kind: 'ask'; id: string; ask: AskKind; args?: AskArgs };

export type ToRoom = { kind: 'select'; selection: string | null } | { kind: 'view'; view: ViewState } | { kind: 'write'; path: string; content: string } | { kind: 'sync' } | { kind: 'answer'; id: string; text: string | null; png: string | null; error?: string };

export type RoomLink = { opened: Promise<void>; send: (message: ToRoom) => void; leave: () => void };

const SUBSCRIBED = 'SUBSCRIBED';

export function peersOf(state: Record<string, Presence[]>, self: string): Extract<FromRoom, { kind: 'peers' }> {
  const members = Object.entries(state)
    .map(([userId, [presence]]) => ({ userId, presence }))
    .filter(({ presence }) => presence?.name)
    .sort((a, b) => (a.presence.joinedAt ?? 0) - (b.presence.joinedAt ?? 0));
  const peers = members.map(({ userId, presence }) => ({ userId, name: presence.name as string, avatar: avatarUrlOf(presence.avatar) ?? undefined, role: presence.role ?? RoomRole.Editor, selection: presence.selection, view: viewOf(presence.view) ?? undefined }));

  return { kind: 'peers', self, peers };
}

export const roomMessageOf = (event: string, payload: Record<string, unknown>) => ({ kind: event, ...payload }) as FromRoom;

export function joinRoom(ticket: RoomTicket, deliver: (message: FromRoom) => void): RoomLink {
  const self = crypto.randomUUID();
  let me: Presence = { name: ticket.name, avatar: ticket.avatar, role: ticket.role, joinedAt: Date.now() };
  const client = createClient(ticket.realtime.url, ticket.realtime.key, { auth: { persistSession: false, autoRefreshToken: false } });
  void client.realtime.setAuth(ticket.token);
  const channel: RealtimeChannel = client.channel(ticket.channel, { config: { private: true, presence: { key: self }, broadcast: { self: false } } });

  const broadcast = (event: Broadcast, payload: Record<string, unknown>) => void channel.send({ type: 'broadcast', event, payload: { from: ticket.name, ...payload } });

  channel.on('presence', { event: 'sync' }, () => deliver(peersOf(channel.presenceState<Presence>(), self)));
  for (const event of Object.values(Broadcast)) {
    channel.on('broadcast', { event }, ({ payload }) => deliver(roomMessageOf(event, payload)));
  }

  const opened = new Promise<void>((resolve) =>
    channel.subscribe((status) => {
      if (status === SUBSCRIBED) {
        void channel.track(me).then(() => resolve());
      }
    })
  );

  const outgoing: { [K in ToRoom['kind']]: (message: Extract<ToRoom, { kind: K }>) => void } = {
    select: ({ selection }) => void channel.track((me = { ...me, selection: selection ?? undefined })),
    view: ({ view }) => void channel.track((me = { ...me, view })),
    write: ({ path, content }) => broadcast(Broadcast.Write, { path, content }),
    sync: () => broadcast(Broadcast.Sync, {}),
    answer: ({ id, text, png, error }) => broadcast(Broadcast.Answer, { id, text, png, error })
  };

  return {
    opened,
    send: (message) => (outgoing[message.kind] as (m: ToRoom) => void)(message),
    leave: () => void client.removeChannel(channel)
  };
}
