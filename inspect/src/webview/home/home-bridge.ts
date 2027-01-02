import type { ImportSource } from '../import-sources';
import type { DesignRead } from '../../../../packages/home-ui/src/new-project/design-importer';
import type { ToHost, ViewMessage } from '../../messages';
import type { FirstChat } from '../first-chat.svelte';
import type { HostBridge } from './product/new-project-ports';

export type Line = { from: 'you' | 'feego'; text: string };

export type OpenAnswer = { ok: true } | { ok: false; reason: string };

export type StageSpot = { x: number; y: number; w: number; h: number; left: number; top: number };

export type StageCard = { x: number; y: number; w: number; h: number; src: string };

export type StagePicture = { key: string; cards: StageCard[] };

export type Arrival = { dir: string; name: string; work: unknown; first: FirstChat | null; stage: StagePicture | null };

export type Landing = { coming: boolean; arrival: Arrival | null };

export type HomeRecent = { dir: string; name: string; at: number; exists: boolean; from?: string };

export type HomeAgent = { id: string; label: string };

export type HomeComputerProject = { key: string; name: string; open: boolean };

export type HomeComputer = { id: string; name: string; online: boolean; lastSeenAt?: string; projects?: HomeComputerProject[] };

export type HomeView = {
  recents: HomeRecent[];
  open: { key: string; name: string }[];
  cloud: { id: string; name: string; cloneUrl: string | null }[];
  computers: HomeComputer[];
  email: string | null;
  signingIn: boolean;
  documents: string;
  agent: string | null;
  agents: HomeAgent[];
  moreAgents: (HomeAgent & { install: string })[];
};

export type AskOutcome = { kind: 'reply'; text: string } | { kind: 'signed-out'; label: string } | { kind: 'none' };

export type ProductBridge = HostBridge & { designRead: (file: string) => Promise<DesignRead>; designConnect: () => Promise<{ kind: string }>; pickParent: () => Promise<string | null>; holdNewAsk: (text: string) => void };

export type DesignSource = `${ImportSource}`;

export type VoiceAsk = ToHost.DictateProbe | ToHost.DictateStart | ToHost.DictateStop | ToHost.VoiceAccept | ToHost.VoiceDecline;

export type HomeBridge = {
  landing: () => Landing;
  onArrival: (handle: (arrival: Arrival) => void) => void;
  arrived: () => void;
  state: () => Promise<HomeView>;
  onState: (handle: (state: HomeView) => void) => void;
  open: (dir: string, lines: Line[], follow: string) => Promise<OpenAnswer | null>;
  openComputer?: (id: string, project?: string) => Promise<OpenAnswer | null>;
  pickFolder: (lines: Line[]) => Promise<OpenAnswer | null>;
  switchTo: (key: string, follow: string) => void;
  forget: (dir: string) => void;
  ask: (text: string, brief: unknown) => Promise<AskOutcome>;
  chooseAgent: (id: string) => void;
  voice: (ask: VoiceAsk) => void;
  onVoice: (handle: (message: ViewMessage) => void) => void;
  signInAgent: () => Promise<boolean>;
  signIn: () => void;
  cloud: () => void;
  settings: () => void;
  checkUpdates: () => void;
  threadNow: (lines: Line[]) => void;
  onProduct: (handle: () => void) => void;
  product: ProductBridge;
  onFlush: (handle: () => void) => void;
  flushed: () => void;
  fills?: (on: boolean) => void;
  keepStage: (key: string, spots: StageSpot[]) => void;
};
