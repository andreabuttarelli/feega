import type { PageState } from '../host/route-states';
import type { Checks } from './state-detect';
export enum EdgeKind {
  Link = 'link',
  Form = 'form',
  Redirect = 'redirect',
  Goto = 'goto'
}

export enum EntryKind {
  Public = 'public',
  Sitemap = 'sitemap',
  Protected = 'protected',
  Auth = 'auth',
  Payment = 'payment',
  Endpoint = 'endpoint'
}

export enum StateKind {
  Empty = 'empty',
  Error = 'error',
  Loading = 'loading',
  NotFound = 'not-found',
  SignedOut = 'signed-out',
  Limit = 'limit'
}

export enum MapFramework {
  SvelteKit = 'sveltekit',
  NextJs = 'nextjs',
  Other = 'other'
}

export enum Mark {
  Changed = 'changed',
  Unseen = 'unseen',
  DeadEnd = 'dead-end',
  Unreachable = 'unreachable'
}

export type RawRef = { to: string; kind: EdgeKind; line: number; file: string; text: string | null };

export type MapEdge = { id: string; from: string; to: string; kind: EdgeKind; file: string; line: number; path: string; text: string | null; count: number; shared: number };

export type StateLabel = { kind: StateKind; text: string; file: string; line: number };

export type MapScreen = { route: string; title: string; folder: string; file: string; dynamic: boolean; states: StateLabel[]; moreStates: number; marks: Mark[]; depth: number; sources: string[]; gated: boolean; cards: PageState[]; checks: Checks; stamp: number };

export type MapEntry = { id: string; kind: EntryKind; title: string; note: string; file: string | null; line: number | null };

export type Box = { x: number; y: number; w: number; h: number };

export type Placement = { id: string; box: Box; picture: Box };

export type Point = { x: number; y: number };

export type Arrow = { id: string; from: string; to: string; d: string; points: Point[]; quiet: boolean };

export type MapColumn = { x: number; w: number; title: string };

export type MapLayout = { placements: Placement[]; arrows: Arrow[]; columns: MapColumn[]; width: number; height: number };

export type RecordedPath = { slug: string; name: string; path: string[] };

export type FlowMapData = {
  project: string;
  framework: MapFramework;
  note: string | null;
  entries: MapEntry[];
  screens: MapScreen[];
  edges: MapEdge[];
  layout: MapLayout;
  recorded: RecordedPath[];
  notFound: string | null;
};
