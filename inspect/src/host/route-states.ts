export enum StateKind {
  Loading = 'loading',
  Error = 'error',
  NotFound = 'not-found',
  Empty = 'empty',
  SignedIn = 'signed-in',
  SignedOut = 'signed-out'
}

export enum StateWay {
  Force = 'force',
  Visit = 'visit',
  Data = 'data',
  None = 'none'
}

export type PageState = { kind: StateKind; way: StateWay };

type Rule = { kind: StateKind; files?: RegExp; text?: RegExp };

const RULES: Rule[] = [
  { kind: StateKind.Loading, files: /(^|\/)loading\.[jt]sx?$/, text: /\{#await\b|<Suspense\b/ },
  { kind: StateKind.Error, files: /(^|\/)(\+error\.svelte|error\.[jt]sx?)$/, text: /\{:catch\b/ },
  { kind: StateKind.NotFound, files: /(^|\/)(\+error\.svelte|not-found\.[jt]sx?)$/ },
  { kind: StateKind.Empty, text: /\{#each[^]*?\{:else\}|\.length\s*===?\s*0|!\w+\.length\b/ },
  { kind: StateKind.SignedIn, text: /\b(SignedIn|useSession|useUser|useAuth|isSignedIn)\b/ },
  { kind: StateKind.SignedOut, text: /\b(SignedOut|isSignedIn)\b/ }
];

const GATED_LIBRARY = /@clerk\/|convex\/react|next-auth\/react|@supabase\/auth-helpers-react|@tanstack\/react-query|from\s+['"]swr['"]/;
const FETCHING = /\bfetch\s*\(|\baxios\b|XMLHttpRequest/;
const FAKEABLE = new Set([StateKind.Loading, StateKind.Error, StateKind.Empty]);
const ROOT = '.';

const dirname = (file: string): string => (file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : ROOT);

function foldersAbove(file: string): string[] {
  const parts = file.split('/').slice(0, -1);

  return [...parts.map((_, i) => parts.slice(0, parts.length - i).join('/')), ROOT];
}

function hasFile(file: string, files: string[], pattern: RegExp): boolean {
  const folders = new Set(foldersAbove(file));

  return files.some((one) => folders.has(dirname(one)) && pattern.test(one));
}

function wayOf(kind: StateKind, text: string): StateWay {
  if (kind === StateKind.NotFound) {
    return StateWay.Visit;
  }

  if (GATED_LIBRARY.test(text)) {
    return StateWay.Force;
  }

  return FAKEABLE.has(kind) && FETCHING.test(text) ? StateWay.Data : StateWay.None;
}

export function statesOf(file: string, files: string[], text: string): PageState[] {
  const found = RULES.filter((rule) => (rule.files && hasFile(file, files, rule.files)) || rule.text?.test(text));

  return found.map(({ kind }) => ({ kind, way: wayOf(kind, text) }));
}
