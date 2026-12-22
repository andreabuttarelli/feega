import { describe, expect, it } from 'vitest';
import { ProviderKind } from './provider';
import { ProviderUnavailable, routedProvider } from './routed-provider';
import { fakeProvider } from './testing/fake-provider';

const TAGS = { app: 'feega-sandbox' };
const SPEC = { tags: TAGS, timeoutMs: 1000, networkPolicy: 'deny-all' as const };

const world = (rows: Record<string, ProviderKind>, current = ProviderKind.Vercel, agent37 = true) => {
  const vercel = fakeProvider();
  const other = fakeProvider();
  const provider = routedProvider({ providers: { [ProviderKind.Vercel]: vercel, [ProviderKind.Agent37]: agent37 ? other : null }, current, kindOf: async (name) => rows[name] ?? null });

  return { vercel, other, provider };
};

describe('the routed provider', () => {
  it('creates on the provider the setting names', async () => {
    const { vercel, other, provider } = world({}, ProviderKind.Agent37);

    await provider.create({ name: 'fs-new', ...SPEC });

    expect(other.boxes.has('fs-new')).toBe(true);
    expect(vercel.boxes.size).toBe(0);
  });

  it('keeps an existing sandbox on the provider it was made with after the setting flips', async () => {
    const { vercel, other, provider } = world({ 'fs-old': ProviderKind.Vercel }, ProviderKind.Agent37);
    await vercel.create({ name: 'fs-old', ...SPEC });

    await provider.stop('fs-old');

    expect(vercel.calls.some((call) => call.op === 'stop' && call.name === 'fs-old')).toBe(true);
    expect(other.calls.some((call) => call.name === 'fs-old')).toBe(false);
  });

  it('falls back to the current provider for a name no row knows', async () => {
    const { vercel, provider } = world({});

    expect((await provider.view('fs-x')).name).toBe('fs-x');
    expect(vercel.calls.map((call) => call.op)).toContain('view');
  });

  it('removes an orphan from every provider, since no row says whose it is', async () => {
    const { vercel, other, provider } = world({});
    await vercel.create({ name: 'fs-orphan', ...SPEC });
    await other.create({ name: 'fs-orphan', ...SPEC });

    await provider.remove('fs-orphan');

    expect(vercel.boxes.has('fs-orphan')).toBe(false);
    expect(other.boxes.has('fs-orphan')).toBe(false);
  });

  it('lists across providers so the reaper sees every sandbox', async () => {
    const { vercel, other, provider } = world({});
    await vercel.create({ name: 'fs-a', ...SPEC });
    await other.create({ name: 'fs-b', ...SPEC });

    expect((await provider.tagged(TAGS)).sort()).toEqual(['fs-a', 'fs-b']);
    expect((await provider.all()).map((one) => one.name).sort()).toEqual(['fs-a', 'fs-b']);
  });

  it('says so when a row belongs to a provider that is not configured', async () => {
    const { provider } = world({ 'fs-old': ProviderKind.Agent37 }, ProviderKind.Vercel, false);

    await expect(provider.stop('fs-old')).rejects.toBeInstanceOf(ProviderUnavailable);
  });
});
