import type { FirstChat } from '../first-chat.svelte';

export type Line = { from: 'you' | 'feego'; text: string };

export type OpenAnswer = { ok: true } | { ok: false; reason: string };

export type Arrival = { dir: string; name: string; work: unknown; first: FirstChat | null };

export type Landing = { coming: boolean; arrival: Arrival | null };

export type HomeRecent = { dir: string; name: string; at: number; exists: boolean };

export type HomeAgent = { id: string; label: string };

export type HomeView = {
  recents: HomeRecent[];
  open: { key: string; name: string }[];
  cloud: { id: string; name: string }[];
  email: string | null;
  agent: string | null;
  agents: HomeAgent[];
  moreAgents: (HomeAgent & { install: string })[];
};

export type AskOutcome = { kind: 'reply'; text: string } | { kind: 'signed-out'; label: string } | { kind: 'none' };

export type DesignSource = 'figma' | 'penpot';

export type HomeBridge = {
  landing: () => Landing;
  onArrival: (handle: (arrival: Arrival) => void) => void;
  arrived: () => void;
  state: () => Promise<HomeView>;
  onState: (handle: (state: HomeView) => void) => void;
  open: (dir: string, lines: Line[], follow: string) => Promise<OpenAnswer | null>;
  pickFolder: (lines: Line[]) => Promise<OpenAnswer | null>;
  switchTo: (key: string, follow: string) => void;
  forget: (dir: string) => void;
  ask: (text: string, brief: unknown) => Promise<AskOutcome>;
  chooseAgent: (id: string) => void;
  signInAgent: () => Promise<boolean>;
  signIn: () => void;
  cloud: () => void;
  clone: (url: string) => void;
  settings: () => void;
  checkUpdates: () => void;
  newProduct: (idea: string, lines: Line[]) => void;
  importDesign: (source: DesignSource, link: string) => void;
  onFlush: (handle: () => void) => void;
  flushed: () => void;
};
