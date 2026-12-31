import { describe, expect, it, vi } from 'vitest';
import { otherProjectRoutes } from './other-project-routes';

describe('otherProjectRoutes', () => {
  it('lists projects when no project name is given', async () => {
    const list = vi.fn(() => ({ projects: [{ name: 'alpha' }] }));
    const look = vi.fn();
    const routes = otherProjectRoutes({ list, look });

    const reply = await routes['/other-projects']!(new URLSearchParams(), { chat: 'c1' });
    expect(reply).toEqual({ projects: [{ name: 'alpha' }] });
    expect(list).toHaveBeenCalledTimes(1);
    expect(look).not.toHaveBeenCalled();
  });

  it('requires a chat when asking for a specific project', async () => {
    const look = vi.fn();
    const routes = otherProjectRoutes({ list: () => ({ projects: [] }), look });

    const reply = await routes['/other-projects']!(new URLSearchParams(), { project: 'alpha' });
    expect(reply).toEqual({ error: 'Looking in another project needs a chat.' });
    expect(look).not.toHaveBeenCalled();
  });

  it('forwards project, path, and search to look', async () => {
    const look = vi.fn(async () => ({ project: 'alpha', matches: ['a.ts:1: hi'] }));
    const routes = otherProjectRoutes({ list: () => ({ projects: [] }), look });

    const reply = await routes['/other-projects']!(new URLSearchParams(), { chat: 'c1', project: 'alpha', path: 'a.ts', search: 'hi' });
    expect(reply).toEqual({ project: 'alpha', matches: ['a.ts:1: hi'] });
    expect(look).toHaveBeenCalledWith('c1', 'alpha', { path: 'a.ts', search: 'hi' });
  });
});
