export enum ProjectStatus {
  Starting = 'starting',
  Ready = 'ready',
  Failed = 'failed'
}

export enum ProjectKind {
  Open = 'open',
  Recent = 'recent'
}

export type MenuProject = { key: string; kind: ProjectKind; name: string; status: ProjectStatus; working: boolean; waiting: number; current: boolean; at: number; icon: string | null };

export type CloudProject = { id: string; name: string };

export type DeskState = {
  projects: MenuProject[];
  cloud: CloudProject[];
  signedIn: boolean;
  fullScreen: boolean;
  platform: string;
  updateReady: boolean;
};

export enum DeskAct {
  Switch = 'switch',
  PickFolder = 'pick-folder',
  OpenCloud = 'open-cloud',
  CloudHome = 'cloud-home',
  Store = 'store',
  InstallUpdate = 'install-update',
  CheckUpdates = 'check-updates',
  CloseProject = 'close-project',
  OpenBrowser = 'open-browser',
  ShowFolder = 'show-folder'
}

export enum DropPage {
  Root = 'root',
  Cloud = 'cloud'
}

export type DeskSummary = { working: boolean; waiting: number };

export type DeskBridge = {
  state: () => Promise<DeskState>;
  onState: (handle: (state: DeskState) => void) => void;
  act: (act: DeskAct, key?: string) => void;
  summary: (summary: DeskSummary) => void;
  takeAsks: () => Promise<string[]>;
};

export const SEARCH_ABOVE = 6;

export const STATE_WORDS = {
  open: 'open',
  working: 'Feego is working',
  starting: 'starting',
  failed: 'did not start',
  recent: 'recent'
};

export const stateWords = (project: MenuProject): string => {
  if (project.kind === ProjectKind.Recent) {
    return STATE_WORDS.recent;
  }
  if (project.status === ProjectStatus.Failed) {
    return STATE_WORDS.failed;
  }
  if (project.status === ProjectStatus.Starting) {
    return STATE_WORDS.starting;
  }
  if (project.working) {
    return STATE_WORDS.working;
  }

  return project.waiting > 0 ? `${project.waiting} to decide` : STATE_WORDS.open;
};

export const matching = (projects: MenuProject[], query: string): MenuProject[] => {
  const needle = query.trim().toLowerCase();

  return needle ? projects.filter((project) => project.name.toLowerCase().includes(needle)) : projects;
};

export enum TileDot {
  None = 'none',
  Working = 'working',
  Decide = 'decide',
  Failed = 'failed'
}

export const dotOf = (project: MenuProject): TileDot => {
  if (project.status === ProjectStatus.Failed) {
    return TileDot.Failed;
  }
  if (project.working) {
    return TileDot.Working;
  }

  return project.waiting > 0 ? TileDot.Decide : TileDot.None;
};

export const TILE_COLOURS = ['#ff5100', '#2f6bff', '#ff8a3d', '#1f4fd8'];

export const tileColour = (name: string): string => {
  const sum = [...name].reduce((total, letter) => total + letter.charCodeAt(0), 0);

  return TILE_COLOURS[sum % TILE_COLOURS.length];
};
