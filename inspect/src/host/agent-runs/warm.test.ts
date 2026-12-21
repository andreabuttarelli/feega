import { describe, expect, it } from 'vitest';
import { agentWarm } from './warm';

const setup = () => {
  const started: string[] = [];
  const stopped: string[] = [];
  const warm = agentWarm<string>({
    start: async (dir) => (started.push(dir), `server:${dir}`),
    stop: (server) => void stopped.push(server)
  });

  return { warm, started, stopped };
};

describe('agentWarm', () => {
  it('starts the dev server of a working run as soon as it is listed', async () => {
    const { warm, started } = setup();

    warm.listed([{ dir: '/trees/a', working: true }]);

    expect(started).toEqual(['/trees/a']);
    expect(await warm.take('/trees/a')).toBe('server:/trees/a');
  });

  it('starts one server per run however often the list repeats', () => {
    const { warm, started } = setup();

    warm.listed([{ dir: '/trees/a', working: true }]);
    warm.listed([{ dir: '/trees/a', working: true }]);

    expect(started).toEqual(['/trees/a']);
  });

  it('ignores runs that are not working', () => {
    const { warm, started } = setup();

    warm.listed([{ dir: '/trees/a', working: false }]);

    expect(started).toEqual([]);
  });

  it('stops the server of a run that left the list', async () => {
    const { warm, stopped } = setup();
    warm.listed([{ dir: '/trees/a', working: true }]);
    await warm.take('/trees/a').then((server) => server && warm.keep('/trees/a', server));

    warm.listed([]);
    await Promise.resolve();

    expect(stopped).toEqual(['server:/trees/a']);
  });

  it('hands a server over once, then has none', async () => {
    const { warm } = setup();
    warm.listed([{ dir: '/trees/a', working: true }]);

    await warm.take('/trees/a');

    expect(await warm.take('/trees/a')).toBeNull();
  });

  it('keeps a server given to it until taken back', async () => {
    const { warm, stopped } = setup();

    warm.keep('/main', 'server:/main');

    expect(stopped).toEqual([]);
    expect(await warm.take('/main')).toBe('server:/main');
  });

  it('stops everything it holds', async () => {
    const { warm, stopped } = setup();
    warm.listed([{ dir: '/trees/a', working: true }]);
    warm.keep('/main', 'server:/main');

    await warm.stopAll();

    expect(stopped.sort()).toEqual(['server:/main', 'server:/trees/a']);
  });

  it('does not start again after a server was taken while the run is still listed', async () => {
    const { warm, started } = setup();
    warm.listed([{ dir: '/trees/a', working: true }]);
    await warm.take('/trees/a');

    warm.listed([{ dir: '/trees/a', working: true }]);

    expect(started).toEqual(['/trees/a']);
  });

  it('keeps the server of a run that returns while the old one is still stopping', async () => {
    const { warm, started, stopped } = setup();
    warm.listed([{ dir: '/trees/a', working: true }]);

    warm.listed([]);
    warm.listed([{ dir: '/trees/a', working: true }]);
    await Promise.resolve();
    await Promise.resolve();

    expect(started).toEqual(['/trees/a', '/trees/a']);
    expect(stopped).toEqual(['server:/trees/a']);
    expect(warm.has('/trees/a')).toBe(true);
  });

  it('shares one server between a preview asking first and the run listed after', async () => {
    const { warm, started } = setup();

    const asked = warm.ensure('/trees/a');
    warm.listed([{ dir: '/trees/a', working: true }]);

    expect(started).toEqual(['/trees/a']);
    expect(await asked).toBe('server:/trees/a');
  });

  it('shares one server between a run listed first and a preview asking after', async () => {
    const { warm, started } = setup();

    warm.listed([{ dir: '/trees/a', working: true }]);
    await warm.ensure('/trees/a');

    expect(started).toEqual(['/trees/a']);
  });

  it('keeps an asked server when the run list does not name it', async () => {
    const { warm, stopped } = setup();
    await warm.ensure('/trees/a');

    warm.listed([]);
    await Promise.resolve();

    expect(stopped).toEqual([]);
    expect(warm.has('/trees/a')).toBe(true);
  });

  it('stops an asked server when it is released', async () => {
    const { warm, stopped } = setup();
    await warm.ensure('/trees/a');

    await warm.release('/trees/a');

    expect(stopped).toEqual(['server:/trees/a']);
    expect(warm.has('/trees/a')).toBe(false);
  });
});
