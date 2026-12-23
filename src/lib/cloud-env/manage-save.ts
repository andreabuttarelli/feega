import type { Plan } from './manage-model';

const HTTP_OK = 200;

export type Call = (path: string, init: { method: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number }>;

type Changes = Pick<Plan, 'puts' | 'removes'>;

const JSON_HEADERS = { 'content-type': 'application/json' };

export async function writeKeys(call: Call, path: string, { puts, removes }: Changes): Promise<boolean> {
  const stored = puts.length === 0 || (await call(path, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ vars: puts }) })).status === HTTP_OK;
  const gone = await Promise.all(removes.map((name) => call(`${path}?key=${encodeURIComponent(name)}`, { method: 'DELETE' })));

  return stored && gone.every((reply) => reply.status === HTTP_OK);
}
