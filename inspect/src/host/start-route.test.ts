import { describe, expect, it } from 'vitest';
import { startRouteOf } from './start-route';

const NOT_FOUND = 404;
const OK = 200;

const serving = (...paths: string[]) => async (path: string) => (paths.includes(path) ? OK : NOT_FOUND);

const pages = (...routes: string[]) => async () => routes.map((route) => ({ route, dynamic: false }));

describe('startRouteOf', () => {
  it('keeps the asked route when the server has it', async () => {
    expect(await startRouteOf('/', pages('/login'), serving('/'))).toEqual({ route: '/', moved: false });
  });

  it('moves to the first route that exists when the app has no home', async () => {
    expect(await startRouteOf('/', pages('/account', '/login'), serving('/login'))).toEqual({ route: '/login', moved: true });
  });

  it('skips dynamic routes', async () => {
    const routes = async () => [{ route: '/[id]', dynamic: true }, { route: '/app', dynamic: false }];
    expect(await startRouteOf('/', routes, serving('/app'))).toEqual({ route: '/app', moved: true });
  });

  it('lists no pages when the server has the asked route', async () => {
    let listed = 0;
    const counting = async () => (listed++, []);
    await startRouteOf('/', counting, serving('/'));
    expect(listed).toBe(0);
  });

  it('stays put when the pages cannot be listed', async () => {
    const broken = async () => {
      throw new Error('unreadable');
    };
    expect(await startRouteOf('/', broken, serving())).toEqual({ route: '/', moved: false });
  });

  it('stays put when no route answers', async () => {
    expect(await startRouteOf('/', pages('/login'), serving())).toEqual({ route: '/', moved: false });
  });

  it('stays put when the server cannot be reached', async () => {
    const down = async () => {
      throw new Error('down');
    };
    expect(await startRouteOf('/', pages('/login'), down)).toEqual({ route: '/', moved: false });
  });
});
