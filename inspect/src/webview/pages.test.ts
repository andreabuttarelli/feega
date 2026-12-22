import { describe, expect, it } from 'vitest';
import { ExampleKind, LINKED_CAP, NOT_FOUND_PATH, addExample, foundPerProject, replacesProject, canvasTarget, Arrival, linkedRoutes, pageRows, seenRoutes, withChosen, withErrorPage, type Found } from './pages';

const found = (route: string, dynamic = false) => ({ route, dynamic });
const none: Found = { seen: [], linked: [], manual: {} };
const knew = (partial: Partial<Found>): Found => ({ ...none, ...partial });

describe('seenRoutes', () => {
  it('remembers each route once, without query or hash', () => {
    expect(seenRoutes(seenRoutes(seenRoutes([], '/a?x=1'), '/a#top'), '/b')).toEqual(['/a', '/b']);
  });
});

describe('pageRows', () => {
  it('marks the page being previewed', () => {
    const rows = pageRows([found('/'), found('/about')], none, '/about?tab=2');

    expect(rows.map((r) => [r.route, r.current])).toEqual([
      ['/', false],
      ['/about', true]
    ]);
  });

  it('marks dynamic routes', () => {
    expect(pageRows([found('/blog/[slug]', true)], none, '/')[0]).toMatchObject({ dynamic: true, current: false, examples: [] });
  });

  it('adds visited routes the project does not declare, after the declared ones', () => {
    const rows = pageRows([found('/'), found('/blog/[slug]', true)], knew({ seen: ['/', '/pricing'] }), '/pricing');

    expect(rows.map((r) => r.route)).toEqual(['/', '/blog/[slug]', '/pricing']);
    expect(rows[2]).toMatchObject({ dynamic: false, current: true });
  });

  it('falls back to the visited routes when none are declared', () => {
    expect(pageRows([], knew({ seen: ['/', '/pricing'] }), '/pricing').map((r) => [r.route, r.current])).toEqual([
      ['/', false],
      ['/pricing', true]
    ]);
  });

  it('is empty before anything is known', () => {
    expect(pageRows([], none, '/')).toEqual([]);
  });
});

describe('linkedRoutes', () => {
  it('remembers the links of every page visited, once each', () => {
    expect(linkedRoutes(linkedRoutes([], ['/a', '/b']), ['/b', '/c'])).toEqual(['/a', '/b', '/c']);
  });

  it('stops growing at the cap', () => {
    const many = Array.from({ length: LINKED_CAP + 20 }, (_, i) => `/p${i}`);

    expect(linkedRoutes([], many)).toHaveLength(LINKED_CAP);
  });
});

describe('addExample', () => {
  it('keeps what was typed per pattern, without repeats', () => {
    const once = addExample({}, '/blog/[slug]', '/blog/a');
    const twice = addExample(addExample(once, '/blog/[slug]', '/blog/a'), '/u/[id]', '/u/1');

    expect(twice).toEqual({ '/blog/[slug]': ['/blog/a'], '/u/[id]': ['/u/1'] });
    expect(once).toEqual({ '/blog/[slug]': ['/blog/a'] });
  });
});

describe('examples of a dynamic route', () => {
  const blog = [found('/'), found('/blog/[slug]', true)];

  it('are the visited routes that match, not separate rows', () => {
    const rows = pageRows(blog, knew({ seen: ['/', '/blog/primo-post'] }), '/blog/primo-post');

    expect(rows.map((r) => r.route)).toEqual(['/', '/blog/[slug]']);
    expect(rows[1].examples).toEqual([{ path: '/blog/primo-post', label: 'primo-post', current: true, kind: ExampleKind.Found }]);
  });

  it('include links found in the page', () => {
    const rows = pageRows(blog, knew({ linked: ['/blog/ciao-mondo', '/about'] }), '/');

    expect(rows[1].examples.map((e) => e.path)).toEqual(['/blog/ciao-mondo']);
  });

  it('include the ones typed by hand', () => {
    const rows = pageRows(blog, knew({ manual: { '/blog/[slug]': ['/blog/mio'] } }), '/');

    expect(rows[1].examples.map((e) => e.path)).toEqual(['/blog/mio']);
  });

  it('merge the three sources without repeats, visited first', () => {
    const rows = pageRows(blog, knew({ seen: ['/blog/b'], linked: ['/blog/a', '/blog/b'], manual: { '/blog/[slug]': ['/blog/c', '/blog/a'] } }), '/');

    expect(rows[1].examples.map((e) => e.path)).toEqual(['/blog/b', '/blog/a', '/blog/c']);
  });

  it('include the ones found in the project source, after visited and linked', () => {
    const rows = pageRows([found('/'), { ...found('/blog/[slug]', true), sourced: ['/blog/s', '/blog/a'] }], knew({ linked: ['/blog/a'], manual: { '/blog/[slug]': ['/blog/c', '/blog/s'] } }), '/');

    expect(rows[1].examples.map((e) => e.path)).toEqual(['/blog/a', '/blog/s', '/blog/c']);
  });

  it('ignore a path that is a declared static route', () => {
    const rows = pageRows([found('/blog/new'), found('/blog/[slug]', true)], knew({ linked: ['/blog/new', '/blog/x'] }), '/');

    expect(rows[1].examples.map((e) => e.path)).toEqual(['/blog/x']);
  });

  it('belong only to the pattern they were typed for', () => {
    const rows = pageRows([found('/a/[x]', true), found('/b/[y]', true)], knew({ manual: { '/a/[x]': ['/a/1'] } }), '/');

    expect(rows.map((r) => r.examples.length)).toEqual([1, 0]);
  });

});

describe('not found example', () => {
  it('ends every dynamic route with a value that cannot exist, outside the examples', () => {
    const row = pageRows([found('/blog/[slug]', true)], knew({ linked: ['/blog/a'] }), '/')[0];

    expect(row.notFound).toEqual({ path: '/blog/feega-not-found', label: 'feega-not-found', current: false, kind: ExampleKind.NotFound });
    expect(row.examples.map((e) => e.path)).toEqual(['/blog/a']);
  });

  it('fills every parameter, catch-all and optional ones too', () => {
    const rows = pageRows([found('/[lang]/docs/[...rest]', true), found('/shop/[[page]]', true)], none, '/');

    expect(rows.map((r) => r.notFound?.path)).toEqual(['/feega-not-found/docs/feega-not-found', '/shop/feega-not-found']);
  });

  it('is current when previewed', () => {
    expect(pageRows([found('/blog/[slug]', true)], none, '/blog/feega-not-found?x=1')[0].notFound?.current).toBe(true);
  });

  it('is absent from static routes', () => {
    expect(pageRows([found('/about')], none, '/')[0].notFound).toBeNull();
  });

  it('is not remembered as a visited page', () => {
    expect(seenRoutes(seenRoutes([], '/blog/feega-not-found'), NOT_FOUND_PATH)).toEqual([]);
  });
});

describe('withErrorPage', () => {
  it('puts the error page first, current when previewed', () => {
    const rows = withErrorPage(pageRows([found('/')], none, NOT_FOUND_PATH), NOT_FOUND_PATH);

    expect(rows.map((r) => [r.route, r.kind, r.current])).toEqual([
      [NOT_FOUND_PATH, ExampleKind.NotFound, true],
      ['/', ExampleKind.Found, false]
    ]);
  });

  it('stays out of an empty list', () => {
    expect(withErrorPage([], '/')).toEqual([]);
  });
});


describe('withChosen', () => {
  const rowsOf = () => pageRows([found('/'), { ...found('/blog/[slug]', true), sourced: ['/blog/s'] }], knew({ linked: ['/blog/a', '/blog/s'] }), '/');
  const firstOf = (rows: ReturnType<typeof rowsOf>, at = 1) => rows[at].examples.map((e) => e.path);

  it('shows the value of the content source before one found in links', () => {
    expect(firstOf(withChosen(rowsOf(), {}))[0]).toBe('/blog/s');
  });

  it('falls back to the first link when nothing backs the route', () => {
    const rows = pageRows([found('/blog/[slug]', true)], knew({ linked: ['/blog/a', '/blog/b'] }), '/');

    expect(firstOf(withChosen(rows, {}), 0)).toEqual(['/blog/a', '/blog/b']);
  });

  it('puts the value picked for the route first and keeps the rest', () => {
    expect(firstOf(withChosen(rowsOf(), { '/blog/[slug]': '/blog/a' }))).toEqual(['/blog/a', '/blog/s']);
  });

  it('puts the not-found value first when it is the one picked', () => {
    const notFound = rowsOf()[1].notFound!.path;

    expect(firstOf(withChosen(rowsOf(), { '/blog/[slug]': notFound }))[0]).toBe(notFound);
  });

  it('ignores a pick that is no longer known', () => {
    expect(firstOf(withChosen(rowsOf(), { '/blog/[slug]': '/blog/gone' }))[0]).toBe('/blog/s');
  });

  it('leaves static pages and routes without values alone', () => {
    const rows = pageRows([found('/'), found('/docs/[...rest]', true)], none, '/');

    expect(withChosen(rows, {})).toEqual(rows);
  });
});

describe('foundPerProject', () => {
  it('shows a project only the pages seen and linked in it', () => {
    const found = foundPerProject();
    found.leave('app', { seen: ['/login'], linked: ['/dashboard'] });

    expect(found.enter('landing')).toEqual({ seen: [], linked: [] });
  });

  it('gives a project back what it had when it comes back', () => {
    const found = foundPerProject();
    found.leave('app', { seen: ['/login'], linked: ['/dashboard'] });
    found.leave('landing', { seen: ['/'], linked: [] });

    expect(found.enter('app')).toEqual({ seen: ['/login'], linked: ['/dashboard'] });
  });
});

describe('replacesProject', () => {
  it('keeps the routes a page asked for before the first project arrived', () => {
    expect(replacesProject('', '/work/app')).toBe(false);
  });

  it('drops the routes of a project that another one replaces', () => {
    expect(replacesProject('/work/app', '/work/other')).toBe(true);
  });

  it('keeps them when the same project reports again', () => {
    expect(replacesProject('/work/app', '/work/app')).toBe(false);
  });
});

describe('canvasTarget', () => {
  it('opens a listed page', () => {
    expect(canvasTarget('/about', '/about', Arrival.Typed)).toBe('/about');
  });

  it('opens a typed address the project does not list', () => {
    expect(canvasTarget(null, '/client', Arrival.Typed)).toBe('/client');
  });

  it('ignores an unlisted page the preview wandered to', () => {
    expect(canvasTarget(null, '/login', Arrival.Followed)).toBeNull();
  });
});
