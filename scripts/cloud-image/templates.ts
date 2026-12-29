import { Agent37Error, type Http } from '../../src/lib/server/cloud-sandbox/agent37-provider';

const API = 'https://api.agent37.com/v1';
const EXEC_API = 'https://sandbox.agent37.app/v1';
const FAILED_REQUEST = 400;
const NOT_FOUND = 404;

export type Template = { name: string; status?: string; revision?: number; description?: string | null };

type Exit = { exit_code?: number; stdout?: string; stderr?: string };

export type Agent37Api = ReturnType<typeof agent37Api>;

export function agent37Api(http: Http, key: string) {
  const call = async <T>(method: string, url: string, headers: Record<string, string>, body?: unknown): Promise<T> => {
    const reply = await http(url, { method, headers: { ...headers, 'Content-Type': 'application/json' }, ...(body !== undefined && { body: JSON.stringify(body) }) });
    const payload = (await reply.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    if (reply.status >= FAILED_REQUEST) {
      throw new Agent37Error(reply.status, payload?.error?.code ?? 'unknown', payload?.error?.message ?? '');
    }

    return payload as T;
  };

  const api = <T>(method: string, path: string, body?: unknown) => call<T>(method, `${API}${path}`, { Authorization: `Bearer ${key}` }, body);

  return {
    async template(name: string): Promise<Template | null> {
      try {
        return await api<Template>('GET', `/templates/${name}`);
      } catch (error) {
        if (error instanceof Agent37Error && error.status === NOT_FOUND) {
          return null;
        }
        throw error;
      }
    },
    snapshot: (id: string, name: string, description: string) => api<Template>('POST', `/instances/${id}/snapshot`, { name, description, mode: 'filesystem' }),
    describe: (name: string, description: string) => api<Template>('PATCH', `/templates/${name}`, { description }),
    dropTemplate: (name: string) => api<unknown>('DELETE', `/templates/${name}`),
    asRoot: (id: string, command: string) => call<Exit>('POST', `${EXEC_API}/instances/${id}/exec`, { 'X-Agent37-Key': key }, { command, user: 'root' })
  };
}
