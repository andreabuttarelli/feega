import { describe, expect, it } from 'vitest';
import { POST } from './+server';

const post = (body: unknown) =>
  POST({ request: new Request('https://oh.feega.app/api/v1/cli/refresh', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json' } }) } as never);

describe('POST /api/v1/cli/refresh', () => {
  it('answers 400 without a refresh token', async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ refresh_token: 7 })).status).toBe(400);
    expect((await post('{nope')).status).toBe(400);
  });
});
