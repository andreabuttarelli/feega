import { describe, expect, it } from 'vitest';
import { buildFlowMap } from './build';
import { memoryFiles } from './files';
import { Column, Verdict, Why, Drawn } from './state-detect';

const NEXT = '{"dependencies":{"next":"15.0.0"}}';
const KIT = '{"devDependencies":{"@sveltejs/kit":"2.0.0"}}';

const nextPage = (body: string, extra: Record<string, string> = {}) =>
  buildFlowMap({ project: 'p', files: memoryFiles({ 'package.json': NEXT, 'app/page.tsx': body, ...extra }) }).screens.find((screen) => screen.route === '/')!.checks;

const kitPage = (body: string, extra: Record<string, string> = {}) =>
  buildFlowMap({ project: 'p', files: memoryFiles({ 'package.json': KIT, 'src/routes/+page.svelte': body, ...extra }) }).screens.find((screen) => screen.route === '/')!.checks;

const client = (body: string) => `'use client';\nimport { useState, useEffect } from 'react';\n${body}`;

const FETCHING = `useEffect(() => { fetch('/api/items').then((r) => r.json()).then(setItems); }, []);`;

describe('a React page that handles its states', () => {
  it('reads if (isError), if (error) return, a loading ternary and a zero length', () => {
    const checks = nextPage(client(`export default function P() {
  const [items, setItems] = useState([]);
  const isError = false;
  const isLoading = false;
  ${FETCHING}
  if (isError) return <p>no</p>;
  return isLoading ? <p>wait</p> : items.length === 0 ? <p>none</p> : <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>;
}`));

    expect([checks[Column.Error], checks[Column.Loading], checks[Column.Empty]].map((c) => c.verdict)).toEqual([Verdict.Present, Verdict.Present, Verdict.Present]);
    expect(checks[Column.Error]).toMatchObject({ file: 'app/page.tsx', line: 8, way: Drawn.Data });
  });

  it('reads if (error) return', () => {
    const checks = nextPage(client(`export default function P() {
  const [error, setError] = useState(null);
  useEffect(() => { fetch('/x').catch(setError); }, []);
  if (error) return <p>broken</p>;
  return <p>ok</p>;
}`));

    expect(checks[Column.Error].verdict).toBe(Verdict.Present);
  });

  it('counts a state flag that nothing draws', () => {
    const checks = nextPage(client(`export default function P() {
  const [loading, setLoading] = useState(true);
  useEffect(() => { fetch('/x').finally(() => setLoading(false)); }, []);
  return <p>ok</p>;
}`));

    expect(checks[Column.Loading].verdict).toBe(Verdict.Present);
  });

  it('forces TanStack Query and SWR', () => {
    const query = nextPage(client(`import { useQuery } from '@tanstack/react-query';
export default function P() {
  const { data, isPending, isError } = useQuery({ queryKey: ['a'], queryFn: () => fetch('/a') });
  if (isPending) return <p>wait</p>;
  if (isError) return <p>no</p>;
  return <ul>{data.map((i) => <li key={i}>{i}</li>)}</ul>;
}`));
    const swr = nextPage(client(`import useSWR from 'swr';
export default function P() {
  const { data, error, isLoading } = useSWR('/a');
  if (error) return <p>no</p>;
  if (!data?.length) return <p>none</p>;
  return <ul>{data.map((i) => <li key={i}>{i}</li>)}</ul>;
}`));

    expect(query[Column.Loading]).toMatchObject({ verdict: Verdict.Present, way: Drawn.Force });
    expect(query[Column.Error]).toMatchObject({ verdict: Verdict.Present, way: Drawn.Force });
    expect(swr[Column.Empty]).toMatchObject({ verdict: Verdict.Present, way: Drawn.Force });
  });

  it('finds them in the component and in the hook the page imports', () => {
    const checks = nextPage(`import { List } from '@/components/List';\nexport default function P() { return <List />; }`, {
      'components/List.tsx': client(`import { useItems } from '../lib/use-items';
export function List() {
  const { items, isError } = useItems();
  if (isError) return <p>no</p>;
  return <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>;
}`),
      'lib/use-items.ts': `import { useEffect, useState } from 'react';
export function useItems() {
  const [items, setItems] = useState([]);
  ${FETCHING}
  return { items, isError: false };
}`
    });

    expect(checks[Column.Error]).toMatchObject({ verdict: Verdict.Present, file: 'components/List.tsx' });
    expect(checks[Column.Empty].verdict).toBe(Verdict.Missing);
  });
});

describe('a page written in .js', () => {
  it('reads its conditions', () => {
    const map = buildFlowMap({ project: 'p', files: memoryFiles({ 'package.json': NEXT, 'app/page.js': "export default async function P() { const all = await fetch('https://a.example/all').then((r) => r.json()); if (all.length === 0) { return <p>none</p>; } return <ul>{all.map((i) => <li key={i}>{i}</li>)}</ul>; }" }) });

    expect(map.screens[0].checks[Column.Empty].verdict).toBe(Verdict.Present);
  });
});

describe('a state that only a prop drives', () => {
  const list = client(`export function List({ isLoading, items }) { return isLoading ? <p>wait</p> : <p>{items}</p>; }`);
  const page = (use: string) => `import { List } from '@/components/List';\nexport default function P() { return ${use}; }`;

  it('counts only when someone passes the prop', () => {
    expect(nextPage(page('<List items={1} />'), { 'components/List.tsx': list })[Column.Loading].verdict).toBe(Verdict.NotNeeded);
    expect(nextPage(page('<List isLoading items={1} />'), { 'components/List.tsx': list })[Column.Loading].verdict).toBe(Verdict.Present);
  });
});

describe('a page that lacks a state', () => {
  it('is missing it when it loads data and never mentions it', () => {
    const checks = nextPage(client(`export default function P() {
  const [items, setItems] = useState([]);
  ${FETCHING}
  return <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>;
}`));

    expect([checks[Column.Loading], checks[Column.Empty], checks[Column.Error]].map((c) => c.verdict)).toEqual([Verdict.Missing, Verdict.Missing, Verdict.Missing]);
  });

  it('is unknown, not missing, when the failure goes somewhere we cannot follow', () => {
    const checks = nextPage(client(`import { toast } from 'sonner';
export default function P() {
  useEffect(() => { fetch('/x').catch(() => toast('no')); }, []);
  return <p>ok</p>;
}`));

    expect(checks[Column.Error].verdict).toBe(Verdict.Unknown);
  });

  it('is unknown when an imported file cannot be found', () => {
    const checks = nextPage(`import { Board } from '@acme/board';\nimport { Gone } from '@/components/Gone';\nexport default function P() { return <Gone />; }`);

    expect(checks[Column.Error].verdict).toBe(Verdict.Unknown);
    expect(checks[Column.Loading].verdict).toBe(Verdict.Unknown);
  });
});

describe('a page that does not need a state', () => {
  it('needs none when it loads nothing and is public', () => {
    const checks = nextPage(`export default function P() { return <ul>{['a', 'b'].map((i) => <li key={i}>{i}</li>)}</ul>; }`);

    expect([Column.Loading, Column.Empty, Column.Error, Column.SignedOut].map((column) => checks[column].verdict)).toEqual(Array(4).fill(Verdict.NotNeeded));
  });

  it('needs no empty state for one thing', () => {
    const checks = nextPage(`export default async function P() { const one = await fetch('https://a.example/one').then((r) => r.json()); return <h1>{one.name}</h1>; }`);

    expect(checks[Column.Empty].verdict).toBe(Verdict.NotNeeded);
    expect(checks[Column.Error].verdict).toBe(Verdict.Missing);
  });
});

describe('how a state is drawn', () => {
  it('cannot draw what only the server decides, and says so', () => {
    const checks = nextPage(`export default async function P() { const all = await fetch('https://a.example/all').then((r) => r.json()); return all.length === 0 ? <p>none</p> : <ul>{all.map((i) => <li key={i}>{i}</li>)}</ul>; }`);

    expect(checks[Column.Empty]).toMatchObject({ verdict: Verdict.Present, way: null, why: Why.ServerOnly });
  });

  it('draws a guarded page signed out', () => {
    const checks = buildFlowMap({
      project: 'p',
      files: memoryFiles({
        'package.json': NEXT,
        'app/login/page.tsx': 'export default function L() { return <p>in</p>; }',
        'app/account/page.tsx': "import { redirect } from 'next/navigation';\nimport { session } from '@/lib/session';\nexport default async function A() { const user = await session();\n  if (!user) redirect('/login');\n  return <p>{user.name}</p>; }",
        'lib/session.ts': 'export const session = async () => null;'
      })
    }).screens.find((screen) => screen.route === '/account')!.checks;

    expect(checks[Column.SignedOut]).toMatchObject({ verdict: Verdict.Present, way: Drawn.SignedOut });
  });
});

describe('a SvelteKit page', () => {
  it('reads blocks, flags and a failed form, and needs no loading for a form', () => {
    const checks = kitPage(`<script lang="ts">let { form } = $props();</script>
<form method="post">{#if form?.message}<p>{form.message}</p>{/if}<button>go</button></form>`, {
      'src/routes/+page.server.ts': 'export const actions = { default: async ({ request }) => { await request.formData(); return { message: "no" }; } };'
    });

    expect(checks[Column.Error]).toMatchObject({ verdict: Verdict.Present, way: null, why: Why.ServerOnly });
    expect(checks[Column.Loading].verdict).toBe(Verdict.NotNeeded);
  });

  it('fakes the fetch of a client page', () => {
    const checks = kitPage(`<script lang="ts">
  import { onMount } from 'svelte';
  let items = $state<string[]>([]);
  let loading = $state(true);
  onMount(async () => { items = await (await fetch('/api')).json(); loading = false; });
</script>
{#if loading}<p>wait</p>{:else}{#each items as item}<p>{item}</p>{:else}<p>none</p>{/each}{/if}`);

    expect(checks[Column.Loading]).toMatchObject({ verdict: Verdict.Present, way: Drawn.Data });
    expect(checks[Column.Empty]).toMatchObject({ verdict: Verdict.Present, way: Drawn.Data });
    expect(checks[Column.Error].verdict).toBe(Verdict.Missing);
  });

  it('reads the server load as data with no state on the client', () => {
    const checks = kitPage(`<script lang="ts">let { data } = $props();</script>{#each data.items as item}<p>{item}</p>{/each}`, {
      'src/routes/+page.server.ts': 'export const load = async ({ fetch }) => ({ items: await (await fetch("/api")).json() });'
    });

    expect(checks[Column.Empty].verdict).toBe(Verdict.Missing);
    expect(checks[Column.Error].verdict).toBe(Verdict.Missing);
    expect(checks[Column.Loading].verdict).toBe(Verdict.NotNeeded);
  });
});

describe('loading on a page the browser only shows once its data is there', () => {
  const each = `<script>let { data } = $props();</script>{#each data.items as item}<p>{item}</p>{/each}`;
  const awaited = 'export const load = async () => ({ items: await db.all() });';

  it('is not needed for a universal load, or a helper only the server load uses', () => {
    const universal = kitPage(each, { 'src/routes/+page.js': 'export const load = async ({ fetch }) => ({ items: await (await fetch("/api")).json() });' });
    const helper = kitPage(each, { 'src/routes/+page.server.js': "import { all } from '$lib/db';\nexport const load = async () => ({ items: await all() });", 'src/lib/db.js': "export const all = () => fetch('https://a.example/all');" });

    expect([universal[Column.Loading].verdict, helper[Column.Loading].verdict]).toEqual([Verdict.NotNeeded, Verdict.NotNeeded]);
  });

  it('is missing when the page awaits a promise without showing it', () => {
    const checks = kitPage(`<script>let { data } = $props();</script>{#await data.items then items}<p>{items}</p>{/await}`, { 'src/routes/+page.server.js': 'export const load = () => ({ items: db.all() });' });

    expect(checks[Column.Loading].verdict).toBe(Verdict.Missing);
  });

  it('is missing when the page fetches as well', () => {
    const checks = kitPage(`<script>import { onMount } from 'svelte'; let more; onMount(async () => { more = await fetch('/more'); });</script>`, { 'src/routes/+page.server.js': awaited });

    expect(checks[Column.Loading].verdict).toBe(Verdict.Missing);
  });

  it('is unknown when the load hands the page a promise it may stream', () => {
    const checks = kitPage(each, { 'src/routes/+page.server.js': 'export const load = () => ({ items: db.all() });' });

    expect(checks[Column.Loading].verdict).toBe(Verdict.Unknown);
  });

  it('is not needed for a Next server page in a project with no loading file', () => {
    const page = 'export default async function P() { const one = await fetch("https://a.example/one").then((r) => r.json()); return <h1>{one.name}</h1>; }';

    expect(nextPage(page)[Column.Loading].verdict).toBe(Verdict.NotNeeded);
    expect(nextPage(page, { 'app/other/loading.tsx': 'export default function L() { return <p>wait</p>; }' })[Column.Loading].verdict).toBe(Verdict.Unknown);
  });
});
