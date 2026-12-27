import { describe, expect, it } from 'vitest';
import { HOLE, refsOf } from './refs';
import { EdgeKind } from './types';

const one = (source: string) => refsOf('a.svelte', source)[0];

describe('refsOf', () => {
  it('reads an anchor with its line and text', () => {
    const ref = one('<div>\n  <a href="/pricing" class="x">See prices</a>\n</div>');

    expect(ref).toMatchObject({ to: '/pricing', kind: EdgeKind.Link, line: 2, text: 'See prices' });
  });

  it('reads the status-first redirect of SvelteKit', () => {
    expect(one("throw redirect(303, '/login')")).toMatchObject({ to: '/login', kind: EdgeKind.Redirect });
  });

  it('reads a redirect built with new URL', () => {
    expect(one("return NextResponse.redirect(new URL('/app', request.url))")).toMatchObject({ to: '/app', kind: EdgeKind.Redirect });
  });

  it('turns a template hole into a placeholder segment', () => {
    expect(one('<a href={`/app/${id}/edit`}>x</a>').to).toBe(`/app/${HOLE}/edit`);
    expect(one('<a href="/app/{id}">x</a>').to).toBe(`/app/${HOLE}`);
  });

  it('drops the base prefix', () => {
    expect(one('<a href="{base}/docs">x</a>').to).toBe('/docs');
    expect(one('<a href={`${origin}/billing`}>x</a>').to).toBe('/billing');
  });

  it('ignores comments, assets, external and same-page actions', () => {
    const source = '<!-- <a href="/old"> -->\n// goto("/gone")\n<img src="/a.png"><a href="https://x.com/y">x</a><form action="?/login">';

    expect(refsOf('a.svelte', source)).toEqual([]);
  });

  it('marks a form action with a path as a form edge', () => {
    expect(one('<form method="POST" action="/logout">')).toMatchObject({ to: '/logout', kind: EdgeKind.Form });
  });

  it('reads goto, router.push and location header', () => {
    expect(one("goto(resolve('/app/new'))").to).toBe('/app/new');
    expect(one("router.push('/settings')")).toMatchObject({ kind: EdgeKind.Goto });
    expect(one("new Response(null, { status: 302, headers: { location: '/done' } })")).toMatchObject({ to: '/done', kind: EdgeKind.Redirect });
  });
});
