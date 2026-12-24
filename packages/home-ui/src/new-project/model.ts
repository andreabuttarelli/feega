export enum Source {
  NewLook = 'new-look',
  Figma = 'figma',
  Penpot = 'penpot'
}

export type ImportSource = Source.Figma | Source.Penpot;

export enum LookLayout {
  Clean = 'clean',
  Poster = 'poster',
  Glow = 'glow',
  Board = 'board'
}

export enum Composition {
  First = 'first',
  Second = 'second',
  Third = 'third'
}

export enum Density {
  Compact = 'compact',
  Regular = 'regular',
  Roomy = 'roomy'
}

export enum Scale {
  Small = 'small',
  Regular = 'regular',
  Large = 'large'
}

export enum LookKind {
  Clean = 'clean',
  Free = 'free'
}

export enum SampleShape {
  Page = 'page',
  Dashboard = 'dashboard',
  App = 'app',
  Shop = 'shop'
}

export type DashData = { bars: number[]; head: string[]; rows: string[][] };

export enum TextCase {
  Normal = 'none',
  Upper = 'uppercase'
}

export enum Device {
  Card = 'card',
  Desktop = 'desktop',
  Phone = 'phone'
}

export type Palette = { page: string; surface: string; ink: string; muted: string; accent: string; onAccent: string; line: string; spot: string };

export type Item = { title: string; line: string };

export type Look = {
  id: string;
  kind: LookKind;
  name: string;
  mood: string;
  brand: string;
  palette: Palette;
  display: string;
  body: string;
  displayWeight: number;
  displayTracking: string;
  displayCase: TextCase;
  radius: number;
  headline: string;
  lede: string;
  nav: string[];
  button: string;
  section: string;
  items: Item[];
  layout: LookLayout;
  composition: Composition;
  density: Density;
  scale: Scale;
  shape: SampleShape;
  dash: DashData | null;
};

export type Imported = { source: ImportSource; fileName: string; look: Look; found: string[]; missing: string[] };

export const SLOT_COUNT = 3;

export const SLOTS = [0, 1, 2];

export const CLEAN_SLOT = 0;

export const FREE_SLOTS = SLOTS.filter((slot) => slot !== CLEAN_SLOT);

export type AgentCard = { role: string; doing: string; step: number; steps: number };

export enum RequestKind {
  Site = 'site',
  Dashboard = 'dashboard',
  App = 'app',
  Shop = 'shop',
  Blog = 'blog'
}

export type LookRequest = { text: string; kind: RequestKind };

export enum FailReason {
  Timeout = 'timeout',
  Unreadable = 'unreadable',
  AgentGone = 'agent-gone',
  NotSignedIn = 'not-signed-in',
  Cancelled = 'cancelled'
}

export type MakerEvent = { kind: 'working'; slot: number; agent: AgentCard } | { kind: 'ready'; slot: number; look: Look } | { kind: 'failed'; slot: number; reason: FailReason };

export type LookMaker = {
  make: (request: LookRequest, round: number, slots: number[], onEvent: (event: MakerEvent) => void, signal: AbortSignal) => Promise<void>;
  change: (look: Look, words: string, slot: number, onEvent: (event: MakerEvent) => void, signal: AbortSignal) => Promise<void>;
};

export type DesignImporter = {
  read: (source: ImportSource, link: string, request: string) => Promise<Imported>;
};

export type DetectedAgent = { id: string; label: string };

export type Agents = { installed: () => Promise<DetectedAgent[]> };

export type BuildLine = { text: string; detail: string; step: number; steps: number };

export enum Framework {
  ReactVite = 'react-vite',
  Next = 'next',
  SvelteKit = 'sveltekit',
  Vue = 'vue',
  Astro = 'astro',
  Nuxt = 'nuxt'
}

export const AUTOMATIC = 'automatic';

export type FrameworkChoice = Framework | typeof AUTOMATIC;

export type Options = { framework: FrameworkChoice; folder: string; name: string };

export type BuildPlan = { request: LookRequest; look: Look; framework: Framework; folder: string; name: string; source: Source };

export enum BuildFailure {
  FolderExists = 'folder-exists',
  ScaffoldFailed = 'scaffold-failed',
  AgentGone = 'agent-gone',
  Timeout = 'timeout',
  Cancelled = 'cancelled'
}

export type BuildResult = { ok: true; path: string } | { ok: false; reason: BuildFailure };

export enum ImportProblem {
  SignedOut = 'signed-out',
  NotConnected = 'not-connected',
  Unreadable = 'unreadable',
  Unsupported = 'unsupported'
}

export class ImportFailure extends Error {
  constructor(readonly problem: ImportProblem) {
    super(problem);
  }
}

export type Builder = {
  build: (plan: BuildPlan, onLine: (line: BuildLine) => void, signal: AbortSignal) => Promise<BuildResult>;
};
