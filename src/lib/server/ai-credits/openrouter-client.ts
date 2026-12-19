import { AiRequestError, failureOf } from './errors';
import type { CreatedKey, KeyPatch, KeyUsage, NewKey, OpenRouterKeys } from './ports';

const KEYS_URL = 'https://openrouter.ai/api/v1/keys';

type Wire = { hash: string; limit: number | null; limit_remaining: number | null; usage: number; disabled?: boolean };

type Config = { managementKey: string; fetch: typeof fetch };

type ErrorBody = { error?: { code?: string; metadata?: { limit_source?: string } } };

const usageOf = (wire: Wire): KeyUsage => ({ hash: wire.hash, limit: wire.limit, remaining: wire.limit_remaining, usage: wire.usage, disabled: wire.disabled ?? false });

async function failureBody(response: Response): Promise<ErrorBody> {
  return (await response.json().catch(() => ({}))) as ErrorBody;
}

export function openRouterKeys(config: Config): OpenRouterKeys {
  async function call(method: string, path: string, body?: unknown): Promise<{ data: Wire; key?: string }> {
    const response = await config.fetch(`${KEYS_URL}${path}`, {
      method,
      headers: { Authorization: `Bearer ${config.managementKey}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) {
      const { error } = await failureBody(response);

      throw new AiRequestError(failureOf({ status: response.status, limitSource: error?.metadata?.limit_source, code: error?.code }));
    }

    return response.json();
  }

  return {
    async create(input: NewKey): Promise<CreatedKey> {
      const created = await call('POST', '', { name: input.name, limit: input.limit, limit_reset: input.limitReset });

      return { ...usageOf(created.data), key: created.key! };
    },
    async read(hash) {
      return usageOf((await call('GET', `/${hash}`)).data);
    },
    async update(hash, patch: KeyPatch) {
      return usageOf((await call('PATCH', `/${hash}`, patch)).data);
    }
  };
}
