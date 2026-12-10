import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { channelOf } from '$lib/server/cloud-vm/signed';
import type { RoomGate } from '$lib/server/cloud-vm/api';
import type { Line, RoomRef } from './cloud-ask';
import { ToolRefusal } from './ports';

export type CloudLineDeps = {
  secret: string;
  realtime: { url: string; key: string };
  mint: ((userId: string, until: number) => Promise<string>) | null;
  gate: RoomGate;
  now: () => number;
};

enum Event {
  Ask = 'ask',
  Answer = 'answer'
}

const SEAT_MS = 2 * 60 * 1000;
const SUBSCRIBED = 'SUBSCRIBED';
const FAILED = new Set(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']);
const NO_MINT = 'Browser editors cannot be asked on this server: SUPABASE_JWT_SECRET is not set.';
const NO_ROOM = 'Could not reach the browser editor room.';

export const realtimeJoin =
  ({ secret, realtime, mint, gate, now }: CloudLineDeps) =>
  async ({ repo, ref }: RoomRef): Promise<Line> => {
    if (!mint) {
      throw new ToolRefusal(NO_MINT);
    }

    const room = channelOf(repo, ref, secret);
    const userId = randomUUID();
    const until = now() + SEAT_MS;
    await gate.admit({ room, userId, until });

    const client = createClient(realtime.url, realtime.key, { auth: { persistSession: false, autoRefreshToken: false } });
    await client.realtime.setAuth(await mint(userId, until));
    const channel = client.channel(room, { config: { private: true, broadcast: { self: false } } });
    let heard: (payload: Record<string, unknown>) => void = () => undefined;
    channel.on('broadcast', { event: Event.Answer }, ({ payload }) => heard(payload));

    const leave = () => void client.removeChannel(channel).then(() => client.realtime.disconnect());

    await new Promise<void>((resolve, reject) =>
      channel.subscribe((status) => {
        if (status === SUBSCRIBED) {
          resolve();
        }
        if (FAILED.has(status)) {
          reject(new ToolRefusal(NO_ROOM));
        }
      })
    ).catch((failure) => (leave(), Promise.reject(failure)));

    return {
      ask: (message) => void channel.send({ type: 'broadcast', event: Event.Ask, payload: message }),
      onAnswer: (handler) => (heard = handler),
      leave
    };
  };
