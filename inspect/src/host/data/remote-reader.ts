import type { Row } from './data-model';
import { rowsOf } from './json-rows';
import { select } from './json-select';
import { callRemote } from './remote-call';
import type { RemotePorts, Secrets } from './remote-ports';
import type { Remote } from './remote-spec';

export type RemoteReaderDeps = { ports: RemotePorts; secrets: Secrets; now: () => number };

export const DEFAULT_REFRESH_SECONDS = 300;
const MS = 1000;

type Cached = { at: number; rows: Row[] };

export function remoteReader({ ports, secrets, now }: RemoteReaderDeps) {
  const cache = new Map<string, Cached>();

  async function fetchRows(source: Remote): Promise<Row[]> {
    const data = await callRemote(source, ports, secrets);

    return rowsOf(select(data, source.rows));
  }

  async function read(source: Remote): Promise<Row[]> {
    const key = JSON.stringify(source);
    const kept = cache.get(key);
    const fresh = kept && now() - kept.at < (source.refresh ?? DEFAULT_REFRESH_SECONDS) * MS;
    if (kept && fresh) {
      return kept.rows;
    }
    const rows = await fetchRows(source);
    cache.set(key, { at: now(), rows });

    return rows;
  }

  return { read, clear: () => cache.clear() };
}

export type RemoteReader = ReturnType<typeof remoteReader>;
