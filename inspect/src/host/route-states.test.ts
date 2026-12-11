import { describe, expect, it } from 'vitest';
import { StateKind, StateWay, statesOf } from './route-states';

const kinds = (file: string, files: string[], text = '') => statesOf(file, files, text).map((state) => state.kind);

describe('statesOf', () => {
  it('finds nothing in a plain page', () => {
    expect(statesOf('src/routes/+page.svelte', ['src/routes/+page.svelte'], '<h1>Hi</h1>')).toEqual([]);
  });

  it('reads the SvelteKit error page above the route as an error and a not found page', () => {
    const files = ['src/routes/+error.svelte', 'src/routes/docs/+page.svelte'];

    expect(kinds('src/routes/docs/+page.svelte', files)).toEqual([StateKind.Error, StateKind.NotFound]);
  });

  it('reads an await block as loading, and its catch branch as an error', () => {
    expect(kinds('src/routes/+page.svelte', [], '{#await load()}...{:then x}{x}{:catch e}oops{/await}')).toEqual([StateKind.Loading, StateKind.Error]);
  });

  it('reads Next loading, error and not-found files of the route and of the folders above it', () => {
    const files = ['app/loading.tsx', 'app/team/error.tsx', 'app/team/not-found.tsx', 'app/team/page.tsx', 'app/other/error.tsx'];

    expect(kinds('app/team/page.tsx', files)).toEqual([StateKind.Loading, StateKind.Error, StateKind.NotFound]);
  });

  it('reads Suspense as loading', () => {
    expect(kinds('app/page.tsx', [], '<Suspense fallback={<p>..</p>}><List /></Suspense>')).toEqual([StateKind.Loading]);
  });

  it('reads an each block with an else branch as an empty state', () => {
    expect(kinds('src/routes/+page.svelte', [], '{#each items as i}{i}{:else}none{/each}')).toEqual([StateKind.Empty]);
  });

  it('reads a length check as an empty state', () => {
    expect(kinds('app/page.tsx', [], 'if (items.length === 0) return <p>none</p>')).toEqual([StateKind.Empty]);
  });

  it('reads signed in and signed out from an auth gate', () => {
    expect(kinds('app/page.tsx', [], '<SignedIn>a</SignedIn><SignedOut>b</SignedOut>')).toEqual([StateKind.SignedIn, StateKind.SignedOut]);
  });

  it('lists each state once, in a fixed order', () => {
    const text = '{#each a as x}{:else}e{/each}{#await p}..{/await}';

    expect(kinds('src/routes/+page.svelte', [], text)).toEqual([StateKind.Loading, StateKind.Empty]);
  });
});

describe('how a state is shown', () => {
  const wayOf = (kind: StateKind, text: string) => statesOf('app/page.tsx', ['app/not-found.tsx', 'app/loading.tsx'], text).find((s) => s.kind === kind)?.way;

  it('visits the not found page', () => {
    expect(wayOf(StateKind.NotFound, '')).toBe(StateWay.Visit);
  });

  it('forces a state when the page uses a library the bridge gates', () => {
    expect(wayOf(StateKind.Loading, "import { useQuery } from '@tanstack/react-query'")).toBe(StateWay.Force);
  });

  it('can only name a state it cannot force', () => {
    expect(wayOf(StateKind.Loading, '<p>plain</p>')).toBe(StateWay.None);
  });
});
