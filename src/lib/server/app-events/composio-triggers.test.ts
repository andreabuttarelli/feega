import { describe, expect, it } from 'vitest';
import { composioTriggers } from './composio-triggers';
import { TriggerFailure } from './trigger-port';

type Call = { url: string; method: string; body: unknown; key: string | null };

function fake(answers: Record<string, { status?: number; body?: unknown }>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    const headers = init?.headers as Record<string, string>;
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined, key: headers['x-api-key'] });
    const path = url.replace('https://backend.composio.dev/api/v3.1', '').split('?')[0];
    const answer = answers[`${init?.method ?? 'GET'} ${path}`] ?? { status: 404 };

    return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status ?? 200 });
  }) as unknown as typeof fetch;

  return { calls, port: composioTriggers({ apiKey: 'key', fetcher }) };
}

const accounts = { 'GET /connected_accounts': { body: { items: [{ id: 'ca_1', toolkit: { slug: 'linear' } }] } } };

describe('composio triggers', () => {
  it('creates the trigger on the connection of the team, pinned by account and by user', async () => {
    const { port, calls } = fake({ ...accounts, 'POST /trigger_instances/LINEAR_ISSUE_CREATED_TRIGGER/upsert': { body: { trigger_id: 'ti_1', type: 'webhook', fallback_reason: null, polling_interval: null } } });

    const made = await port.create('org-a', { toolkit: 'linear', slug: 'LINEAR_ISSUE_CREATED_TRIGGER', config: { team_id: 't1' } });

    expect(made).toEqual({ triggerId: 'ti_1', connectedAccountId: 'ca_1' });
    expect(calls[0].url).toContain('user_ids=org-a');
    expect(calls[1].body).toEqual({ user_id: 'org-a', connected_account_id: 'ca_1', trigger_config: { team_id: 't1' } });
    expect(calls.every((call) => call.key === 'key')).toBe(true);
  });

  it('refuses to create a trigger for an app the team has not connected', async () => {
    const { port } = fake(accounts);

    await expect(port.create('org-a', { toolkit: 'stripe', slug: 'STRIPE_X', config: {} })).rejects.toMatchObject({ kind: TriggerFailure.NotConnected });
  });

  it('removes a trigger and treats one already gone as removed', async () => {
    const { port, calls } = fake({ 'DELETE /trigger_instances/manage/ti_1': { body: { trigger_id: 'ti_1' } }, 'DELETE /trigger_instances/manage/ti_2': { status: 410 } });

    await port.remove('ti_1');
    await port.remove('ti_2');

    expect(calls.map((call) => call.method)).toEqual(['DELETE', 'DELETE']);
  });

  it('fails on a Composio error instead of pretending it removed the trigger', async () => {
    const { port } = fake({ 'DELETE /trigger_instances/manage/ti_3': { status: 500 } });

    await expect(port.remove('ti_3')).rejects.toMatchObject({ kind: TriggerFailure.Unavailable });
  });

  it('lists the active triggers of given accounts and the event kinds of given apps', async () => {
    const { port } = fake({
      'GET /trigger_instances/active': { body: { items: [{ id: 'ti_1', trigger_name: 'LINEAR_ISSUE_CREATED_TRIGGER', connected_account_id: 'ca_1', disabled_at: null }], next_cursor: null } },
      'GET /triggers_types': { body: { items: [{ slug: 'LINEAR_ISSUE_CREATED_TRIGGER', name: 'Issue created', description: 'A new issue.', toolkit: { slug: 'linear' }, config: { properties: { team_id: {} } } }] } }
    });

    expect(await port.active(['ca_1'])).toEqual([{ triggerId: 'ti_1', slug: 'LINEAR_ISSUE_CREATED_TRIGGER', connectedAccountId: 'ca_1' }]);
    expect(await port.active([])).toEqual([]);
    expect(await port.kinds(['linear'])).toEqual([expect.objectContaining({ slug: 'LINEAR_ISSUE_CREATED_TRIGGER', toolkit: 'linear', description: 'A new issue.' })]);
  });
});
