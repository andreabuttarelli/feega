import { describe, expect, it, vi } from 'vitest';
import { composioApps } from '$lib/server/composio/composio-apps';
import { POST } from '../../../routes/api/v1/apps/run/+server';
import { memoryStore } from './memory-store';
import { readForRun, type Reader } from './reading';

const state = vi.hoisted(() => ({ reader: null as unknown, tags: [] as string[], executed: [] as string[] }));
const port = () =>
  composioApps({
    apiKey: 'k',
    fetcher: (async (url: string) => (url.includes('/execute/') ? (state.executed.push(url), Response.json({ successful: true, data: 1 })) : Response.json({ toolkit: { slug: 'zorblax' }, tags: state.tags }))) as unknown as typeof fetch
  });

vi.mock('$lib/server/composio/apps-access-live', () => ({ appsAccess: async () => ({ orgId: 'org' }) }));
vi.mock('$lib/server/composio/instance', () => ({ appsPort: () => port() }));
vi.mock('$lib/server/proactive/live', () => ({
  machineReader: async () => state.reader,
  machineRead: (reader: Reader, tool: string, args: Record<string, unknown>) => readForRun({ read: port().read, log: memoryStore().logRead, now: Date.now }, reader, tool, args)
}));

let said: string | undefined;

const call = async (tags: string[], reader: Reader | null) => {
  Object.assign(state, { tags, reader, executed: [] });
  const request = new Request('https://oh.test/api/v1/apps/run', { method: 'POST', body: JSON.stringify({ tool: 'ZORBLAX_THING' }) });
  const answer = await POST({ request, url: new URL(request.url) } as never);

  said = ((await answer.json()) as { error?: string }).error;

  return [answer.status, state.executed.length];
};

const run = { orgId: 'org', runId: 'run1', apps: ['zorblax'] };

describe('running an app tool while an automatic run is open', () => {
  it('refuses anything that is not only reading', async () => {
    expect(await call(['createHint'], run)).toEqual([400, 0]);
    expect(said).toBe('I am finishing something for the project, try again in a few minutes.');
  });

  it('says the same for an app the run does not follow', async () => {
    await call(['createHint'], { ...run, apps: [] });

    expect(said).toBe('I am finishing something for the project, try again in a few minutes.');
  });

  it('lets a read through', async () => {
    expect(await call(['readOnlyHint'], run)).toEqual([200, 1]);
  });

  it('runs a write when no run is open', async () => {
    expect(await call(['createHint'], null)).toEqual([200, 1]);
  });
});
