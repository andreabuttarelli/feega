import { parse } from '@babel/parser';
import MagicString from 'magic-string';

export enum PageState {
  Default = 'default',
  SignedIn = 'signed-in',
  SignedOut = 'signed-out',
  Loading = 'loading',
  Empty = 'empty',
  Error = 'error'
}

export const STATE_KEY = 'feega-state';

enum Wrap {
  Gate = '__fgGate',
  Merge = '__fgHook',
  Replace = '__fgValue'
}

type Shapes = Partial<Record<PageState, unknown>>;

type Rule = { from: RegExp; name: string; wrap: Wrap; shows?: PageState[]; shapes?: Shapes };

const DEFAULT_IMPORT = 'default';
const ORIGINAL_PREFIX = '__fgO_';
const REACT_FILE = /\.(?:jsx|tsx|js|mjs)$/;
const USE_CLIENT = /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*['"]use client['"]/;
const CLERK = /^@clerk\/(?:nextjs|clerk-react|react|remix|chrome-extension|tanstack-start)$/;
const CONVEX = /^convex\/react$/;
const NEXT_AUTH = /^next-auth\/react$/;
const SUPABASE = /^@supabase\/auth-helpers-react$/;
const QUERY = /^@tanstack\/react-query$/;
const SWR = /^swr$/;

const PREVIEW_USER = { id: 'user_preview', firstName: 'Preview', lastName: 'User', fullName: 'Preview User', imageUrl: '', primaryEmailAddress: { emailAddress: 'preview@feega.app' }, email: 'preview@feega.app', name: 'Preview User' };
const FORCED_ERROR = { name: 'Error', message: 'Something went wrong' };
const QUERY_IDLE = { isLoading: false, isPending: false, isFetching: false, isError: false, error: null };

const RULES: Rule[] = [
  { from: CLERK, name: 'SignedIn', wrap: Wrap.Gate, shows: [PageState.SignedIn] },
  { from: CLERK, name: 'SignedOut', wrap: Wrap.Gate, shows: [PageState.SignedOut] },
  { from: CLERK, name: 'ClerkLoading', wrap: Wrap.Gate, shows: [PageState.Loading] },
  { from: CLERK, name: 'ClerkLoaded', wrap: Wrap.Gate, shows: [PageState.SignedIn, PageState.SignedOut, PageState.Empty, PageState.Error] },
  { from: CONVEX, name: 'Authenticated', wrap: Wrap.Gate, shows: [PageState.SignedIn] },
  { from: CONVEX, name: 'Unauthenticated', wrap: Wrap.Gate, shows: [PageState.SignedOut] },
  { from: CONVEX, name: 'AuthLoading', wrap: Wrap.Gate, shows: [PageState.Loading] },
  { from: CLERK, name: 'useUser', wrap: Wrap.Merge, shapes: { [PageState.SignedIn]: { isLoaded: true, isSignedIn: true, user: PREVIEW_USER }, [PageState.SignedOut]: { isLoaded: true, isSignedIn: false, user: null }, [PageState.Loading]: { isLoaded: false, isSignedIn: undefined, user: undefined } } },
  { from: CLERK, name: 'useAuth', wrap: Wrap.Merge, shapes: { [PageState.SignedIn]: { isLoaded: true, isSignedIn: true, userId: 'user_preview', sessionId: 'sess_preview' }, [PageState.SignedOut]: { isLoaded: true, isSignedIn: false, userId: null, sessionId: null }, [PageState.Loading]: { isLoaded: false, isSignedIn: undefined, userId: undefined } } },
  { from: NEXT_AUTH, name: 'useSession', wrap: Wrap.Merge, shapes: { [PageState.SignedIn]: { data: { user: PREVIEW_USER, expires: '2999-01-01T00:00:00.000Z' }, status: 'authenticated' }, [PageState.SignedOut]: { data: null, status: 'unauthenticated' }, [PageState.Loading]: { data: undefined, status: 'loading' } } },
  { from: SUPABASE, name: 'useSession', wrap: Wrap.Replace, shapes: { [PageState.SignedIn]: { access_token: 'preview', user: PREVIEW_USER }, [PageState.SignedOut]: null, [PageState.Loading]: null } },
  { from: SUPABASE, name: 'useUser', wrap: Wrap.Replace, shapes: { [PageState.SignedIn]: PREVIEW_USER, [PageState.SignedOut]: null, [PageState.Loading]: null } },
  { from: QUERY, name: 'useQuery', wrap: Wrap.Merge, shapes: { [PageState.Loading]: { ...QUERY_IDLE, isLoading: true, isPending: true, isFetching: true, status: 'pending', data: undefined }, [PageState.Empty]: { ...QUERY_IDLE, status: 'success', data: [] }, [PageState.Error]: { ...QUERY_IDLE, isError: true, status: 'error', data: undefined, error: FORCED_ERROR } } },
  { from: SWR, name: DEFAULT_IMPORT, wrap: Wrap.Merge, shapes: { [PageState.Loading]: { data: undefined, error: undefined, isLoading: true, isValidating: true }, [PageState.Empty]: { data: [], error: undefined, isLoading: false, isValidating: false }, [PageState.Error]: { data: undefined, error: FORCED_ERROR, isLoading: false, isValidating: false } } }
];

export const STATE_RUNTIME = `function __fgForced() {
  const [state, set] = __fgState(null);
  __fgEffect(() => {
    try {
      set(sessionStorage.getItem(${JSON.stringify(STATE_KEY)}));
    } catch {}
  }, []);
  return state === null || state === ${JSON.stringify(PageState.Default)} ? null : state;
}
function __fgGate(Original, shows) {
  return function FeegaGate(props) {
    const state = __fgForced();
    return state === null ? __fgCreate(Original, props) : shows.includes(state) ? (props.children ?? null) : null;
  };
}
function __fgHook(original, shapes) {
  return function (...args) {
    const result = original(...args);
    const shape = shapes[__fgForced()];
    return shape ? { ...result, ...shape } : result;
  };
}
function __fgValue(original, shapes) {
  return function (...args) {
    const result = original(...args);
    const state = __fgForced();
    return state in shapes ? shapes[state] : result;
  };
}`;

const REACT_IMPORT = `import { createElement as __fgCreate, useEffect as __fgEffect, useState as __fgState } from 'react';`;

export type GateOptions = { serverComponents: boolean };

type Node = { type: string; start: number; end: number; source?: { value: string }; importKind?: string; specifiers?: Specifier[] };

type Specifier = { type: string; start: number; end: number; importKind?: string; imported?: { name?: string; value?: string }; local: { name: string; start: number; end: number } };

const importedName = (specifier: Specifier) => (specifier.type === 'ImportDefaultSpecifier' ? DEFAULT_IMPORT : (specifier.imported?.name ?? specifier.imported?.value ?? ''));

const initializer = (rule: Rule, local: string) => (rule.wrap === Wrap.Gate ? `${rule.wrap}(${ORIGINAL_PREFIX}${local}, ${JSON.stringify(rule.shows)})` : `${rule.wrap}(${ORIGINAL_PREFIX}${local}, ${JSON.stringify(rule.shapes)})`);

export function gateSource(code: string, file: string, { serverComponents }: GateOptions): string | null {
  if (!REACT_FILE.test(file.split('?')[0]) || (serverComponents && !USE_CLIENT.test(code))) {
    return null;
  }
  const typed = /\.tsx?$/.test(file.split('?')[0]);
  const body = parse(code, { sourceType: 'module', plugins: typed ? ['jsx', 'typescript'] : ['jsx'], errorRecovery: true }).program.body as unknown as Node[];
  const imports = body.filter((node) => node.type === 'ImportDeclaration');
  const out = new MagicString(code);
  const wrapped: string[] = [];

  for (const declaration of imports.filter((node) => node.importKind !== 'type')) {
    for (const specifier of (declaration.specifiers ?? []).filter((one) => one.importKind !== 'type')) {
      const rule = RULES.find((one) => one.from.test(declaration.source!.value) && one.name === importedName(specifier));
      if (!rule) {
        continue;
      }
      const local = specifier.local.name;
      out.overwrite(specifier.local.start, specifier.local.end, `${ORIGINAL_PREFIX}${local}`);
      specifier.local.start === specifier.start && specifier.type === 'ImportSpecifier' && out.appendLeft(specifier.local.start, `${importedName(specifier)} as `);
      wrapped.push(`const ${local} = ${initializer(rule, local)};`);
    }
  }
  if (wrapped.length === 0) {
    return null;
  }
  out.appendRight(imports[imports.length - 1].end, `\n${REACT_IMPORT}\n${STATE_RUNTIME}\n${wrapped.join('\n')}`);

  return out.toString();
}
