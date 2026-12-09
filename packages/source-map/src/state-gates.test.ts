import { describe, expect, it } from 'vitest';
import { PageState, STATE_KEY, STATE_RUNTIME, gateSource } from './state-gates';

const CLIENT = { serverComponents: false };
const CLERK = `'use client';\nimport { SignedIn, SignedOut } from '@clerk/nextjs';\n\nexport const A = () => <><SignedIn><p>Welcome back</p></SignedIn><SignedOut><p>Please sign in</p></SignedOut></>;\n`;

function runtime(forced: string | null) {
  const react = { createElement: (type: (p: unknown) => unknown, props: unknown) => `original:${type.name}`, useEffect: (fn: () => void) => fn(), useState: (initial: unknown) => [initial, (value: unknown) => (state = value)] };
  let state: unknown = null;
  const storage = { getItem: (key: string) => (key === STATE_KEY ? forced : null) };
  const make = new Function('__fgCreate', '__fgEffect', '__fgState', 'sessionStorage', `${STATE_RUNTIME}\nreturn { __fgGate, __fgHook, __fgValue, forced: () => state };`);

  return make(react.createElement, react.useEffect, (initial: unknown) => [state ?? initial, react.useState(initial)[1]], storage) as { __fgGate: Function; __fgHook: Function; __fgValue: Function };
}

describe('gateSource components', () => {
  it('wraps the Clerk gates and keeps the originals under another name', () => {
    const out = gateSource(CLERK, 'a.tsx', CLIENT)!;

    expect(out).toContain('SignedIn as __fgO_SignedIn');
    expect(out).toContain('const SignedIn = __fgGate(__fgO_SignedIn');
    expect(out).toContain(`from '@clerk/nextjs'`);
  });

  it('leaves a file without a known import alone', () => {
    expect(gateSource(`import { x } from 'y';\nexport const a = 1;\n`, 'a.tsx', CLIENT)).toBeNull();
  });

  it('leaves a type import alone', () => {
    expect(gateSource(`import type { SignedIn } from '@clerk/nextjs';\n`, 'a.tsx', CLIENT)).toBeNull();
  });

  it('skips a server component, which cannot read the preview state', () => {
    expect(gateSource(CLERK.replace(`'use client';\n`, ''), 'app/page.tsx', { serverComponents: true })).toBeNull();
    expect(gateSource(CLERK, 'app/page.tsx', { serverComponents: true })).not.toBeNull();
  });

  it('keeps an alias the file gave the import', () => {
    const out = gateSource(`import { SignedIn as In } from '@clerk/nextjs';\n`, 'a.tsx', CLIENT)!;

    expect(out).toContain('SignedIn as __fgO_In');
    expect(out).toContain('const In = __fgGate(__fgO_In');
  });
});

const rerendered = (render: (props?: unknown) => unknown, props?: unknown) => (render(props), render(props));

describe('the runtime of a gate', () => {
  const original = function Original() {
    return null;
  };

  it('shows children only in the states it is for', () => {
    const { __fgGate } = runtime(PageState.SignedOut);
    const signedIn = __fgGate(original, [PageState.SignedIn]);
    const signedOut = __fgGate(original, [PageState.SignedOut]);

    expect(rerendered(signedIn, { children: 'kids' })).toBeNull();
    expect(rerendered(signedOut, { children: 'kids' })).toBe('kids');
  });

  it('renders the original when no state is forced', () => {
    expect(runtime(null).__fgGate(original, [PageState.SignedIn])({ children: 'kids' })).toBe('original:Original');
  });

  it('renders the original on the default state', () => {
    expect(runtime(PageState.Default).__fgGate(original, [PageState.SignedIn])({})).toBe('original:Original');
  });
});

describe('the runtime of a hook', () => {
  const real = () => ({ data: { user: 'real' }, status: 'authenticated', update: 'kept' });

  it('merges the forced shape over what the hook returned', () => {
    const wrapped = runtime(PageState.SignedOut).__fgHook(real, { [PageState.SignedOut]: { data: null, status: 'unauthenticated' } });

    expect(rerendered(wrapped)).toEqual({ data: null, status: 'unauthenticated', update: 'kept' });
  });

  it('passes the result through when the state has no shape', () => {
    expect(rerendered(runtime(PageState.Empty).__fgHook(real, { [PageState.SignedOut]: { status: 'x' } }))).toEqual(real());
  });

  it('replaces the whole value for a hook that returns a session or null', () => {
    const wrapped = runtime(PageState.SignedOut).__fgValue(() => ({ user: 'real' }), { [PageState.SignedOut]: null });

    expect(rerendered(wrapped)).toBeNull();
  });

  it('keeps passing arguments to the hook', () => {
    const seen: unknown[] = [];
    runtime(null).__fgHook((...args: unknown[]) => (seen.push(...args), {}), {})('key', 2);

    expect(seen).toEqual(['key', 2]);
  });
});

describe('gateSource hooks', () => {
  it('wraps next-auth, react-query, swr, clerk and supabase hooks', () => {
    const code = `import { useSession } from 'next-auth/react';\nimport { useQuery } from '@tanstack/react-query';\nimport useSWR from 'swr';\nimport { useUser } from '@clerk/clerk-react';\nimport { useSession as useSupa } from '@supabase/auth-helpers-react';\n`;
    const out = gateSource(code, 'a.tsx', CLIENT)!;

    expect(out).toContain('const useSession = __fgHook(__fgO_useSession');
    expect(out).toContain('const useQuery = __fgHook(__fgO_useQuery');
    expect(out).toContain('const useSWR = __fgHook(__fgO_useSWR');
    expect(out).toContain('const useUser = __fgHook(__fgO_useUser');
    expect(out).toContain('const useSupa = __fgValue(__fgO_useSupa');
  });

  it('forces the next-auth status', () => {
    const out = gateSource(`import { useSession } from 'next-auth/react';\n`, 'a.tsx', CLIENT)!;

    expect(out).toContain('"unauthenticated"');
    expect(out).toContain('"loading"');
  });

  it('puts the runtime after the last import, once', () => {
    const out = gateSource(`import a from 'a';\nimport { SignedIn } from '@clerk/nextjs';\nimport b from 'b';\n\nconst x = 1;\n`, 'a.tsx', CLIENT)!;

    expect(out.indexOf('function __fgGate')).toBeGreaterThan(out.indexOf(`from 'b'`));
    expect(out.match(/function __fgGate/g)).toHaveLength(1);
    expect(out.indexOf('function __fgGate')).toBeLessThan(out.indexOf('const x = 1'));
  });
});
