import type { CollectionsPort } from '@feega/cms-ui/collections/port';
import { EntryOp, type CollectionView, type EntryAsk, type EntryReply } from '../../../packages/md-collections/src/types';
import { ToHost, type HostMessage } from '../messages';

type Deps = { send: (message: HostMessage) => void; encode: (file: File) => Promise<string>; refusal: (file: File) => string | null };

const UNREACHABLE = 'The editor did not answer';

export function entriesPort({ send, encode, refusal }: Deps) {
  let seq = 0;
  const waiting = new Map<number, (reply: EntryReply) => void>();
  const watchers = new Set<(list: CollectionView[]) => void>();

  const ask = (what: EntryAsk) =>
    new Promise<EntryReply>((resolve) => {
      seq += 1;
      waiting.set(seq, resolve);
      send({ kind: ToHost.Entry, id: seq, ask: what });
    });

  const failure = (reply: EntryReply): string => (reply.ok ? UNREACHABLE : reply.reason);

  const port: CollectionsPort = {
    watch(handler) {
      watchers.add(handler);

      return () => watchers.delete(handler);
    },
    refresh: () => send({ kind: ToHost.CollectionsList }),
    async read(path) {
      const reply = await ask({ op: EntryOp.Read, path });
      if (!reply.ok || reply.text === undefined) {
        throw new Error(failure(reply));
      }

      return reply.text;
    },
    async save(path, text) {
      const reply = await ask({ op: EntryOp.Write, path, text });

      return reply.ok ? { ok: true } : { ok: false, error: reply.reason };
    },
    async create(collection, title, locale) {
      const reply = await ask({ op: EntryOp.Create, collection, title, locale });

      return reply.ok && reply.path !== undefined ? { ok: true, path: reply.path, text: reply.text ?? '' } : { ok: false, error: failure(reply) };
    },
    async remove(path) {
      const reply = await ask({ op: EntryOp.Remove, path });

      return reply.ok ? { ok: true } : { ok: false, error: reply.reason };
    },
    async upload(file) {
      if (refusal(file)) {
        return null;
      }
      const reply = await ask({ op: EntryOp.Upload, name: file.name, data: await encode(file) });

      return reply.ok ? (reply.url ?? null) : null;
    }
  };

  return {
    port,
    listed: (list: CollectionView[]) => watchers.forEach((watcher) => watcher(list)),
    answered(id: number, reply: EntryReply) {
      waiting.get(id)?.(reply);
      waiting.delete(id);
    }
  };
}
