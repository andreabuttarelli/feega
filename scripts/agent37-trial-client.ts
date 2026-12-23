const API = 'https://api.agent37.com/v1';

export enum Limit {
  Enforced = 'enforced',
  Exempt = 'exempt'
}

type Reply = { status: number; json: () => Promise<unknown> };

type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<Reply>;

type Config = { key: string; fetchFn: FetchFn; nowMs: () => number; startedAtMs: number; limitMs: number; prefix: string };

type Listed = { id: string; name: string | null };

const MINUTE_MS = 60_000;

export function trialClient({ key, fetchFn, nowMs, startedAtMs, limitMs, prefix }: Config) {
  const created = new Set<string>();
  const templates = new Set<string>();

  const guard = () => {
    if (nowMs() - startedAtMs > limitMs) {
      throw new Error(`run limit of ${limitMs / MINUTE_MS} minutes reached`);
    }
  };

  async function api<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}, limit: Limit = Limit.Enforced): Promise<{ status: number; body: T }> {
    if (limit === Limit.Enforced) {
      guard();
    }
    const reply = await fetchFn(`${API}${path}`, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

    return { status: reply.status, body: (await reply.json().catch(() => null)) as T };
  }

  const remove = async (path: string): Promise<void> => {
    const { status } = await api('DELETE', path, undefined, {}, Limit.Exempt).catch(() => ({ status: 0 }));
    console.log(`cleanup ${path}: ${status}`);
  };

  const listed = async (): Promise<Listed[]> => {
    const { body } = await api<{ data: Listed[] }>('GET', '/instances', undefined, {}, Limit.Exempt).catch(() => ({ body: null }));

    return body?.data ?? [];
  };

  const ours = (one: Listed) => one.name?.startsWith(prefix) === true;

  return {
    api,
    guard,
    track: (id: string) => created.add(id),
    trackTemplate: (name: string) => templates.add(name),

    async cleanup(): Promise<string[]> {
      const ids = new Set([...created, ...(await listed()).filter(ours).map((one) => one.id)]);
      for (const id of ids) {
        await remove(`/instances/${id}`);
      }
      for (const name of templates) {
        await remove(`/templates/${name}`);
      }

      return (await listed()).filter(ours).map((one) => one.id);
    }
  };
}
