import { describe, expect, it } from 'vitest';
import { hostKeyPair, verifyProof, HostAction } from '../../../packages/share-protocol/src/host-proof';
import { Reply, type TokenReply } from './api';
import { keepLinked, LinkEnd, type Connection } from './link';

const ID = 'abcdefghij';
const ORIGIN = 'http://abcdefghij.localhost:8787';

type Opened = { token: string; origin: string; ticket: () => Promise<string | null>; end: () => void; closed: boolean };

async function rig(script: TokenReply[], whenSleeping: (beat: number, opened: Opened[]) => void = () => undefined) {
  const keys = await hostKeyPair();
  const said: string[] = [];
  const opened: Opened[] = [];
  const proofs: string[] = [];
  let beat = 0;
  const abort = new AbortController();

  const run = keepLinked({
    id: ID,
    privateKey: keys.privateKey,
    version: '0.9.0',
    platform: 'linux',
    heartbeatMs: 1,
    signal: abort.signal,
    say: (line) => said.push(line),
    now: () => 1_000,
    api: {
      pair: async () => ({ refused: 'unused' }),
      revoke: async () => true,
      token: async (_id, proof) => {
        proofs.push(proof);

        return script[Math.min(beat++, script.length - 1)];
      }
    },
    sleep: async () => {
      whenSleeping(beat, opened);
      if (beat >= script.length) {
        abort.abort();
      }
    },
    connect: ({ token, origin, ticket, onEnded }) => {
      const link = { token, origin, ticket, closed: false, end: onEnded };
      opened.push(link);
      const connection: Connection = {
        close: () => {
          link.closed = true;
        }
      };

      return connection;
    }
  });

  return { run, said, opened, proofs, keys };
}

const token = (name: string): TokenReply => ({ reply: Reply.Token, token: name, origin: ORIGIN });

describe('keepLinked', () => {
  it('waits for the pairing code to be confirmed, then connects to the relay once', async () => {
    const { run, said, opened } = await rig([{ reply: Reply.Waiting }, { reply: Reply.Waiting }, token('t1'), token('t2')]);

    expect(await run).toBe(LinkEnd.Stopped);
    expect(said.filter((line) => line.includes('waiting for you to confirm')).length).toBe(1);
    expect(opened.map((link) => link.token)).toEqual(['t1']);
  });

  it('hands the newest token to the relay connection when it reconnects', async () => {
    const { run, opened } = await rig([token('t1'), token('t2')]);

    await run;

    expect(await opened[0].ticket()).toBe('t2');
  });

  it('signs every request with the host key for the token action', async () => {
    const { run, proofs, keys } = await rig([token('t1')]);

    await run;

    expect(await verifyProof(keys.publicKey, proofs[0], ID, HostAction.Token, 1_000)).toBe(true);
  });

  it('drops the connection while remote access is off, returns when the owner turns it on, and closes on stop', async () => {
    const { run, said, opened } = await rig([token('t1'), { reply: Reply.RemoteOff }, token('t3')]);

    await run;

    expect(opened.map((link) => [link.token, link.closed])).toEqual([
      ['t1', true],
      ['t3', true]
    ]);
    expect(said.some((line) => line.includes('remote access is off'))).toBe(true);
  });

  it('reconnects with a fresh token after the relay ended the connection', async () => {
    const { run, opened } = await rig([token('t1'), token('t2'), token('t3')], (beat, links) => beat === 1 && links[0].end());

    await run;

    expect(opened.map((link) => link.token)).toEqual(['t1', 't2']);
  });

  it('stops for good when the host is revoked and closes the connection', async () => {
    const { run, opened, said } = await rig([token('t1'), { reply: Reply.Revoked }, token('never')]);

    expect(await run).toBe(LinkEnd.Revoked);
    expect(opened[0].closed).toBe(true);
    expect(opened).toHaveLength(1);
    expect(said.some((line) => line.includes('revoked'))).toBe(true);
  });

  it('stops when the account no longer knows this key', async () => {
    const { run } = await rig([{ reply: Reply.Refused }]);

    expect(await run).toBe(LinkEnd.Refused);
  });

  it('keeps the connection through a server that cannot be reached', async () => {
    const { run, opened } = await rig([token('t1'), { reply: Reply.Unreachable }, { reply: Reply.Unreachable }]);

    await run;

    expect(opened.map((link) => link.token)).toEqual(['t1']);
  });
});
