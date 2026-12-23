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

export enum LookKind {
  Clean = 'clean',
  Free = 'free'
}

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
};

export type Imported = { source: ImportSource; fileName: string; look: Look; found: string[]; missing: string[] };

export const SLOT_COUNT = 3;

export const SLOTS = [0, 1, 2];

export const CLEAN_SLOT = 0;

export const FREE_SLOTS = SLOTS.filter((slot) => slot !== CLEAN_SLOT);

export type AgentCard = { role: string; doing: string; step: number; steps: number };

export type MakerEvent = { kind: 'working'; slot: number; agent: AgentCard } | { kind: 'ready'; slot: number; look: Look };

export type LookMaker = {
  make: (request: string, round: number, slots: number[], onEvent: (event: MakerEvent) => void) => Promise<void>;
  change: (look: Look, words: string, slot: number, onEvent: (event: MakerEvent) => void) => Promise<void>;
};

export type DesignImporter = {
  read: (source: ImportSource, link: string, request: string) => Promise<Imported>;
};

export type DetectedAgent = { id: string; label: string };

export type Agents = { installed: () => Promise<DetectedAgent[]> };

export type BuildLine = { text: string; detail: string; step: number; steps: number };

export enum Framework {
  Next = 'next',
  ReactVite = 'react-vite',
  Astro = 'astro'
}

export type Options = { framework: Framework; folder: string; name: string };

export type BuildPlan = { request: string; look: Look; options: Options; source: Source };

export type Builder = {
  build: (plan: BuildPlan, onLine: (line: BuildLine) => void) => Promise<void>;
};
