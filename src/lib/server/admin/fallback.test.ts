import { describe, expect, it, vi } from 'vitest';
import { withFallback, isMissingFunction } from './fallback';

type Source = { one: (n: number) => Promise<string> };

const missing = { code: 'PGRST202' };

describe('fallback', () => {
  it('uses the primary while it works', async () => {
    const primary: Source = { one: vi.fn().mockResolvedValue('sql') };
    const fallback: Source = { one: vi.fn().mockResolvedValue('paged') };

    expect(await withFallback(primary, fallback, isMissingFunction).one(1)).toBe('sql');
    expect(fallback.one).not.toHaveBeenCalled();
  });

  it('answers from the fallback when the function is missing, passing the arguments on', async () => {
    const primary: Source = { one: vi.fn().mockRejectedValue(missing) };
    const fallback: Source = { one: vi.fn().mockResolvedValue('paged') };

    expect(await withFallback(primary, fallback, isMissingFunction).one(4)).toBe('paged');
    expect(fallback.one).toHaveBeenCalledWith(4);
  });

  it('asks the primary only once about a missing function', async () => {
    const primary: Source = { one: vi.fn().mockRejectedValue(missing) };
    const fallback: Source = { one: vi.fn().mockResolvedValue('paged') };
    const source = withFallback(primary, fallback, isMissingFunction);

    await source.one(1);
    await source.one(2);

    expect(primary.one).toHaveBeenCalledTimes(1);
  });

  it('lets any other error through', async () => {
    const primary: Source = { one: vi.fn().mockRejectedValue(new Error('timeout')) };
    const fallback: Source = { one: vi.fn() };

    await expect(withFallback(primary, fallback, isMissingFunction).one(1)).rejects.toThrow('timeout');
    expect(fallback.one).not.toHaveBeenCalled();
  });

  it('recognises a function missing from the schema cache and from Postgres', () => {
    expect(isMissingFunction({ code: 'PGRST202' })).toBe(true);
    expect(isMissingFunction({ code: '42883' })).toBe(true);
    expect(isMissingFunction({ code: '57014' })).toBe(false);
    expect(isMissingFunction(null)).toBe(false);
  });
});
