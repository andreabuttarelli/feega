import type { MapScreen } from '../flow-map/types';
import { Column, Drawn, Verdict, Why, type Check } from '../flow-map/state-detect';
import { StateWay, type SnapJob } from './canvas-snaps';
import { Context } from './flow-context';

export const NORMAL = 'normal';

export type Shown = typeof NORMAL | Column;

export const COLUMNS: { id: Shown; label: string }[] = [
  { id: NORMAL, label: 'Normal' },
  { id: Column.Loading, label: 'Loading' },
  { id: Column.Empty, label: 'Empty' },
  { id: Column.Error, label: 'Error' },
  { id: Column.SignedOut, label: 'Signed out' }
];

export enum Kind {
  Picture = 'picture',
  Missing = 'missing',
  NotNeeded = 'not-needed',
  Cannot = 'cannot',
  Unknown = 'unknown'
}

export enum Filter {
  None = 'none',
  Error = 'error',
  Missing = 'missing',
  Cannot = 'cannot'
}

export enum Blocked {
  SignIn = 'sign-in',
  Example = 'example',
  Capture = 'capture'
}

export const REASONS: Record<Why | Blocked, string> = {
  [Why.ServerOnly]: 'server only',
  [Why.OwnFlag]: 'own flag',
  [Why.OwnCheck]: 'own check',
  [Why.NotFollowed]: 'code not followed',
  [Why.HandledElsewhere]: 'handled somewhere else',
  [Why.MayWait]: 'may not wait',
  [Blocked.SignIn]: 'needs a sign in',
  [Blocked.Example]: 'needs an example',
  [Blocked.Capture]: 'did not show'
};

export const EXPLAINED: Record<Why | Blocked, string> = {
  [Why.ServerOnly]: 'The server decides it, so the preview cannot fake it.',
  [Why.OwnFlag]: 'A flag of your own sets it, so the preview cannot switch it.',
  [Why.OwnCheck]: 'Your own sign-in check decides it, so the preview cannot switch it.',
  [Why.NotFollowed]: 'Part of the code behind this page could not be read.',
  [Why.HandledElsewhere]: 'The code mentions it, but not in a way that shows what is on screen.',
  [Why.MayWait]: 'Feega cannot tell whether anyone waits on screen for this data.',
  [Blocked.SignIn]: 'This page asks for a sign in first.',
  [Blocked.Example]: 'This address has a part that needs a real value.',
  [Blocked.Capture]: 'The page was asked for this state and did not show it.'
};

const DRAWN_TEXT: Record<Drawn, string> = {
  [Drawn.Data]: 'The data requests are faked in the preview. Nothing is written to your code.',
  [Drawn.Force]: 'The data or sign-in library is told to answer this way, in the preview only.',
  [Drawn.SignedOut]: 'The page is opened without your session.'
};

const NORMAL_TEXT = 'The page as your app draws it.';

export type Cell = { kind: Kind; why: Why | Blocked | null; job: SnapJob | null; how: string; file: string; line: number | null };

export type Ground = { target: string | null; signedIn: boolean; order: number; failed: (key: string) => boolean };

const SMALL = { device: { w: 900, h: 600 }, scale: 0.45, maxHeight: 600 };
const FULL = { device: { w: 1440, h: 900 }, scale: 0.5 };

export const PREFIX = 'states::';

export const keyOf = (screen: { route: string; stamp: number }, column: Shown) => `${PREFIX}${screen.route}::${column}::${screen.stamp}`;

export const jobOf = (key: string, target: string, order: number, sources: string[], more: Partial<SnapJob> = {}): SnapJob => ({ key, target, x: 0, y: order, width: 1, height: 1, ...SMALL, sources: [...sources], ...more });

export const fullJobOf = (job: SnapJob): SnapJob => ({ ...job, key: `${job.key}::full`, maxHeight: undefined, ...FULL });

const VERDICT_KINDS: Record<Exclude<Verdict, Verdict.Present>, Kind> = { [Verdict.Missing]: Kind.Missing, [Verdict.NotNeeded]: Kind.NotNeeded, [Verdict.Unknown]: Kind.Unknown };

const EXTRAS: Record<Drawn, (column: Column) => Partial<SnapJob>> = {
  [Drawn.Data]: (column) => ({ state: { way: StateWay.Data, kind: column } }),
  [Drawn.Force]: (column) => ({ state: { way: StateWay.Force, kind: column } }),
  [Drawn.SignedOut]: () => ({ context: Context.SignedOut })
};

export function cellOf(screen: MapScreen, column: Shown, ground: Ground): Cell {
  const check: Check | null = column === NORMAL ? null : screen.checks[column];
  const at = { file: check?.file ?? screen.file, line: check?.line ?? null };

  if (check && check.verdict !== Verdict.Present) {
    return { kind: VERDICT_KINDS[check.verdict], why: check.why, job: null, how: '', ...at };
  }
  const blocked = (why: Why | Blocked): Cell => ({ kind: Kind.Cannot, why, job: null, how: EXPLAINED[why], ...at });
  if (check && check.way === null) {
    return blocked(check.why ?? Why.OwnFlag);
  }
  if (ground.target === null) {
    return blocked(Blocked.Example);
  }
  if (screen.gated && !ground.signedIn && check?.way !== Drawn.SignedOut) {
    return blocked(Blocked.SignIn);
  }
  const key = keyOf(screen, column);
  if (ground.failed(key)) {
    return blocked(Blocked.Capture);
  }
  const extra = check ? EXTRAS[check.way!](column as Column) : {};

  return { kind: Kind.Picture, why: null, job: jobOf(key, ground.target, ground.order, screen.sources, extra), how: check ? DRAWN_TEXT[check.way!] : NORMAL_TEXT, ...at };
}
