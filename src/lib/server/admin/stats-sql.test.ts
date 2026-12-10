import { describe, expect, it, vi } from 'vitest';
import { InternalScope } from '$lib/admin/internal-scope';
import { ACTIVATED_FILTERS, activatedArgs, rawArgs } from '$lib/admin/retention-activated';
import { DEFAULT_FILTERS, rpcArgs } from '$lib/admin/retention-filters';
import { GrowthMetric } from './stats-growth';
import { sqlGrowth, sqlInsights, sqlProjects, type Rpc } from './stats-sql';

const RANGE = { preset: '7d', from: '2026-11-29', to: '2026-12-05' } as const;

describe('sql insights', () => {
  const WINDOW = { p_from: '2026-11-29', p_to: '2026-12-05', p_today: '2026-12-05' };
  const EMPTY = { firsts: [], retained: [], weekActive: [] };
  const MISSING = { code: 'PGRST202' };
  const without = (...gone: string[]) => vi.fn(async (fn: string) => (gone.includes(fn) ? Promise.reject(MISSING) : EMPTY));

  it('asks active now for the 30 minutes ending at now', async () => {
    const rpc = vi.fn().mockResolvedValue({ count: 1, minutes: [] });

    await sqlInsights(rpc).activeNow(new Date('2026-12-05T10:00:00Z'));

    expect(rpc).toHaveBeenCalledWith('admin_active_now', { p_now: '2026-12-05T10:00:00.000Z' });
  });

  describe('countries', () => {
    it('leaves internal devices out by default', async () => {
      const rpc = vi.fn().mockResolvedValue([]);

      await sqlInsights(rpc).countries(RANGE, InternalScope.Exclude);

      expect(rpc).toHaveBeenCalledWith('admin_countries_v2', { p_from: '2026-11-29', p_to: '2026-12-05', p_exclude_internal: true });
    });

    it('asks the plain function when internal devices are wanted', async () => {
      const rpc = vi.fn().mockResolvedValue([]);

      await sqlInsights(rpc).countries(RANGE, InternalScope.Include);

      expect(rpc).toHaveBeenCalledWith('admin_countries', { p_from: '2026-11-29', p_to: '2026-12-05' });
    });

    it('falls back to the plain function while the new one is missing', async () => {
      const rpc = vi.fn(async (fn: string) => (fn === 'admin_countries_v2' ? Promise.reject(MISSING) : [{ country: 'IT', installs: 1 }]));

      expect(await sqlInsights(rpc as unknown as Rpc).countries(RANGE, InternalScope.Exclude)).toEqual([{ country: 'IT', installs: 1 }]);
      expect(rpc).toHaveBeenLastCalledWith('admin_countries', { p_from: '2026-11-29', p_to: '2026-12-05' });
    });
  });

  describe('cohorts', () => {
    it('asks the newest function for the filters, internal left out and daily counts', async () => {
      const rpc = vi.fn().mockResolvedValue(EMPTY);

      const result = await sqlInsights(rpc).cohorts(RANGE, '2026-12-05', DEFAULT_FILTERS, InternalScope.Exclude);

      expect(rpc).toHaveBeenCalledWith('admin_retention_v3', { ...WINDOW, ...rawArgs(DEFAULT_FILTERS, InternalScope.Exclude) });
      expect(result).toEqual({ raw: EMPTY, filters: DEFAULT_FILTERS, extended: true, internal: true });
    });

    it('answers with the filtered function, internal not applied, while v3 is missing', async () => {
      const rpc = without('admin_retention_v3');

      const result = await sqlInsights(rpc as unknown as Rpc).cohorts(RANGE, '2026-12-05', DEFAULT_FILTERS, InternalScope.Exclude);

      expect(rpc).toHaveBeenLastCalledWith('admin_retention_v2', { ...WINDOW, ...rpcArgs(DEFAULT_FILTERS) });
      expect(result).toEqual({ raw: EMPTY, filters: DEFAULT_FILTERS, extended: true, internal: false });
    });

    it('answers with the legacy function and the default filters when v2 is missing too', async () => {
      const rpc = without('admin_retention_v3', 'admin_retention_v2');

      const result = await sqlInsights(rpc as unknown as Rpc).cohorts(RANGE, '2026-12-05', { ...DEFAULT_FILTERS, entry: 'edit' }, InternalScope.Exclude);

      expect(rpc).toHaveBeenLastCalledWith('admin_retention', WINDOW);
      expect(result).toEqual({ raw: EMPTY, filters: DEFAULT_FILTERS, extended: false, internal: false });
    });

    it('stops asking for a missing function once it is known gone', async () => {
      const rpc = without('admin_retention_v3');
      const source = sqlInsights(rpc as unknown as Rpc);

      await source.cohorts(RANGE, '2026-12-05', DEFAULT_FILTERS, InternalScope.Exclude);
      await source.cohorts(RANGE, '2026-12-05', DEFAULT_FILTERS, InternalScope.Exclude);

      expect(rpc.mock.calls.filter(([fn]) => fn === 'admin_retention_v3')).toHaveLength(1);
    });

    it('lets any other failure through', async () => {
      const rpc = vi.fn().mockRejectedValue(new Error('timeout'));

      await expect(sqlInsights(rpc).cohorts(RANGE, '2026-12-05', DEFAULT_FILTERS, InternalScope.Exclude)).rejects.toThrow('timeout');
    });
  });

  describe('activated', () => {
    it('asks for weekly counts of devices that edited', async () => {
      const rpc = vi.fn().mockResolvedValue(EMPTY);

      const result = await sqlInsights(rpc).activated(RANGE, '2026-12-05', InternalScope.Exclude);

      expect(rpc).toHaveBeenCalledWith('admin_retention_v3', { ...WINDOW, ...activatedArgs(InternalScope.Exclude) });
      expect(result).toEqual({ raw: EMPTY, internal: true });
    });

    it('falls back to the filtered function, with the same definition, internal not applied', async () => {
      const rpc = without('admin_retention_v3');

      const result = await sqlInsights(rpc as unknown as Rpc).activated(RANGE, '2026-12-05', InternalScope.Exclude);

      expect(rpc).toHaveBeenLastCalledWith('admin_retention_v2', { ...WINDOW, ...rpcArgs(ACTIVATED_FILTERS) });
      expect(result).toEqual({ raw: EMPTY, internal: false });
    });

    it('is not available without either function', async () => {
      const rpc = without('admin_retention_v3', 'admin_retention_v2');

      expect(await sqlInsights(rpc as unknown as Rpc).activated(RANGE, '2026-12-05', InternalScope.Exclude)).toBeNull();
    });
  });

  describe('internal list', () => {
    it('is ready when the database knows the list', async () => {
      expect(await sqlInsights(vi.fn().mockResolvedValue([])).internalReady()).toBe(true);
    });

    it('is not ready while the table function is missing', async () => {
      expect(await sqlInsights(vi.fn().mockRejectedValue(MISSING)).internalReady()).toBe(false);
    });
  });
});

describe('sql growth', () => {
  it('maps the rows of one metric to day counts', async () => {
    const rpc = vi.fn().mockResolvedValue([{ day: '2026-12-01', installs: 4 }]);

    expect(await sqlGrowth(rpc).firstDays(GrowthMetric.RelayShares, InternalScope.Exclude)).toEqual([{ day: '2026-12-01', count: 4 }]);
    expect(rpc).toHaveBeenCalledWith('admin_growth_first_days', { p_metric: 'relayShares' });
  });

  it('leaves internal devices out of installs and devices', async () => {
    const rpc = vi.fn().mockResolvedValue([]);

    await sqlGrowth(rpc).firstDays(GrowthMetric.Devices, InternalScope.Exclude);

    expect(rpc).toHaveBeenCalledWith('admin_growth_first_days_v2', { p_metric: 'devices', p_exclude_internal: true });
  });

  it('asks the plain function when internal devices are wanted', async () => {
    const rpc = vi.fn().mockResolvedValue([]);

    await sqlGrowth(rpc).firstDays(GrowthMetric.Installs, InternalScope.Include);

    expect(rpc).toHaveBeenCalledWith('admin_growth_first_days', { p_metric: 'installs' });
  });

  it('falls back to the plain function while the new one is missing', async () => {
    const rpc = vi.fn(async (fn: string) => (fn === 'admin_growth_first_days_v2' ? Promise.reject({ code: 'PGRST202' }) : [{ day: '2026-12-01', installs: 2 }]));

    expect(await sqlGrowth(rpc as unknown as Rpc).firstDays(GrowthMetric.Installs, InternalScope.Exclude)).toEqual([{ day: '2026-12-01', count: 2 }]);
  });
});

describe('sql projects', () => {
  it('shapes the summary the function returns', async () => {
    const rpc = vi.fn().mockResolvedValue({ empty: false, installs: 2, devices: 1, counts: [{ dim: 'frameworks', value: 'next', installs: 2 }], perInstall: [], publicRepos: [] });

    const data = await sqlProjects(rpc).summary();

    expect(rpc).toHaveBeenCalledWith('admin_projects_summary');
    expect(data.frameworks).toEqual([{ value: 'next', installs: 2 }]);
  });
});
