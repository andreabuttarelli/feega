import { ActionId, Place, type Candidate, type Step } from './intent';
import { Source } from '../../../packages/home-ui/src/new-project/model';
import type { RecentInfo, ShellState } from '../main/types';

export type ActionPorts = {
  pickFolder: () => void;
  openDir: (dir: string, follow: string) => void;
  switchTab: (tab: string, follow: string) => void;
  newProduct: (idea: string) => void;
  importDesign: (source: Source.Figma | Source.Penpot, link: string) => void;
  clone: (url: string) => void;
  settings: () => void;
  signIn: () => void;
  checkUpdates: () => void;
  cloud: () => void;
};

type Action = { line: (step: Step) => string; run: (ports: ActionPorts, step: Step) => void };

const TAB_PREFIX = 'tab:';
const CLOUD_PREFIX = 'cloud:';

const openKey = (ports: ActionPorts, step: Step) => {
  if (step.arg.startsWith(TAB_PREFIX)) {
    ports.switchTab(step.arg.slice(TAB_PREFIX.length), step.follow);
    return;
  }
  step.arg.startsWith(CLOUD_PREFIX) ? ports.cloud() : ports.openDir(step.arg, step.follow);
};

export const ACTIONS: Record<ActionId, Action> = {
  [ActionId.OpenProject]: { line: (step) => `opening ${step.label}${step.follow ? ', then your next ask goes in as a draft' : ''}`, run: openKey },
  [ActionId.OpenFolder]: { line: (step) => (step.arg ? `opening ${step.arg}` : 'choose the folder'), run: (ports, step) => (step.arg ? ports.openDir(step.arg, '') : ports.pickFolder()) },
  [ActionId.NewProduct]: { line: () => 'starting a new product with your idea', run: (ports, step) => ports.newProduct(step.arg) },
  [ActionId.BringFigma]: { line: (step) => (step.arg ? 'reading your Figma file' : 'bring in a Figma design'), run: (ports, step) => ports.importDesign(Source.Figma, step.arg) },
  [ActionId.BringPenpot]: { line: (step) => (step.arg ? 'reading your Penpot file' : 'bring in a Penpot design'), run: (ports, step) => ports.importDesign(Source.Penpot, step.arg) },
  [ActionId.CloneGithub]: { line: (step) => `cloning ${step.arg}`, run: (ports, step) => ports.clone(step.arg) },
  [ActionId.OpenSettings]: { line: () => 'opening settings', run: (ports) => ports.settings() },
  [ActionId.SignIn]: { line: () => 'opening the sign in', run: (ports) => ports.signIn() },
  [ActionId.Update]: { line: () => 'checking for updates', run: (ports) => ports.checkUpdates() }
};

export const candidatesOf = (state: ShellState): Candidate[] => {
  const open = state.tabs.map((tab) => ({ key: `${TAB_PREFIX}${tab.id}`, name: tab.name, place: Place.Open }));
  const openDirs = new Set(state.tabs.map((tab) => tab.dir));
  const recent = state.recents.filter((one: RecentInfo) => one.exists && !openDirs.has(one.dir)).map((one) => ({ key: one.dir, name: one.name, place: Place.Recent }));
  const cloud = state.home.filter((row) => row.dir === null && row.projectId !== null).map((row) => ({ key: `${CLOUD_PREFIX}${row.projectId}`, name: row.name, place: Place.Cloud }));

  return [...open, ...recent, ...cloud];
};
