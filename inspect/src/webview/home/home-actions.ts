import type { DesignSource, HomeView } from './home-bridge';
import { ActionId, Place, type Candidate, type Step } from './intent';

export type ActionPorts = {
  pickFolder: () => void;
  open: (dir: string, follow: string) => void;
  switchTo: (key: string, follow: string) => void;
  newProduct: (idea: string) => void;
  importDesign: (source: DesignSource, link: string) => void;
  clone: (url: string) => void;
  template: () => void;
  settings: () => void;
  signIn: () => void;
  checkUpdates: () => void;
  cloud: () => void;
};

type Action = { line: (step: Step) => string; run: (ports: ActionPorts, step: Step) => void };

const OPEN_PREFIX = 'open:';
const CLOUD_PREFIX = 'cloud:';

const openKey = (ports: ActionPorts, { arg, follow }: Step) => {
  if (arg.startsWith(OPEN_PREFIX)) {
    ports.switchTo(arg.slice(OPEN_PREFIX.length), follow);
    return;
  }
  if (arg.startsWith(CLOUD_PREFIX)) {
    ports.cloud();
    return;
  }
  ports.open(arg, follow);
};

export const ACTIONS: Record<ActionId, Action> = {
  [ActionId.OpenProject]: { line: (step) => (step.follow ? 'here it is. I start on your ask.' : 'here it is.'), run: openKey },
  [ActionId.OpenFolder]: { line: (step) => (step.arg ? 'here it is.' : 'choose the folder.'), run: (ports, step) => (step.arg ? ports.open(step.arg, '') : ports.pickFolder()) },
  [ActionId.NewProduct]: { line: () => 'a new product, good.', run: (ports, step) => ports.newProduct(step.arg) },
  [ActionId.BringFigma]: { line: (step) => (step.arg ? 'reading your Figma file.' : 'bring in a Figma design.'), run: (ports, step) => ports.importDesign('figma', step.arg) },
  [ActionId.BringPenpot]: { line: (step) => (step.arg ? 'reading your Penpot file.' : 'bring in a Penpot design.'), run: (ports, step) => ports.importDesign('penpot', step.arg) },
  [ActionId.CloneGithub]: { line: (step) => `cloning ${step.arg}`, run: (ports, step) => ports.clone(step.arg) },
  [ActionId.OpenSettings]: { line: () => 'here are the settings.', run: (ports) => ports.settings() },
  [ActionId.SignIn]: { line: () => 'opening the sign in.', run: (ports) => ports.signIn() },
  [ActionId.Update]: { line: () => 'checking for updates.', run: (ports) => ports.checkUpdates() }
};

export const candidatesOf = ({ open, recents, cloud }: HomeView): Candidate[] => {
  const names = new Set(open.map((one) => one.name));

  return [
    ...open.map((one) => ({ key: `${OPEN_PREFIX}${one.key}`, name: one.name, place: Place.Open })),
    ...recents.filter((one) => one.exists && !names.has(one.name)).map((one) => ({ key: one.dir, name: one.name, place: Place.Recent })),
    ...cloud.map((one) => ({ key: `${CLOUD_PREFIX}${one.id}`, name: one.name, place: Place.Cloud }))
  ];
};
