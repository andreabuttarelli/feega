import { basename, relative, sep } from 'node:path';
import { frameworkLabelOf } from '../../inspect/src/host/framework-label';

export enum Entry {
  Ask = 'ask',
  Project = 'project',
  Dashboard = 'dashboard'
}

export enum Route {
  Ask = 'ask',
  Project = 'project',
  Dashboard = 'dashboard'
}

export enum Outcome {
  Project = 'project',
  Dashboard = 'dashboard',
  Default = 'default'
}

export type Detected = { app: string; name: string; framework: string; where: string };

export type Menu = { header: string; options: string[] };

export type EntryOutcome = { outcome: Outcome.Project; app: string } | { outcome: Outcome.Dashboard } | { outcome: Outcome.Default };

const DASHBOARD_OPTION = 'Open the Feega dashboard';
const HERE = '.';

const FRAMEWORK_NAMES: Record<string, string> = {
  next: 'Next.js',
  nuxt: 'Nuxt',
  sveltekit: 'SvelteKit',
  astro: 'Astro',
  remix: 'Remix',
  'react router': 'React Router',
  svelte: 'Svelte',
  vue: 'Vue',
  react: 'React',
  vite: 'Vite'
};

const FIXED_ROUTE: Partial<Record<Entry, Route>> = {
  [Entry.Project]: Route.Project,
  [Entry.Dashboard]: Route.Dashboard
};

export const routeOf = ({ entry, interactive }: { entry: Entry; interactive: boolean }): Route => FIXED_ROUTE[entry] ?? (interactive ? Route.Ask : Route.Project);

const frameworkOf = (label: string) => FRAMEWORK_NAMES[label] ?? label;

const nameOf = (manifestText: string | null, fallback: string): string => {
  try {
    const name = JSON.parse(manifestText ?? '').name;

    return typeof name === 'string' && name ? name : fallback;
  } catch {
    return fallback;
  }
};

const whereOf = (workspace: string, app: string) => {
  const inside = relative(workspace, app).split(sep).join('/');

  return inside ? `./${inside}` : HERE;
};

export async function detectedOf(workspace: string, apps: string[], read: (dir: string) => Promise<string | null>): Promise<Detected[]> {
  return Promise.all(
    apps.map(async (app) => {
      const manifest = await read(app);

      return { app, name: nameOf(manifest, basename(app)), framework: frameworkLabelOf(manifest ?? ''), where: whereOf(workspace, app) };
    })
  );
}

const lineOf = ({ name, framework, where }: Detected) => `${name} (${frameworkOf(framework)}) in ${where}`;

export function menuOf(detected: Detected[]): Menu {
  if (detected.length === 1) {
    return { header: `Found ${lineOf(detected[0])}`, options: [`Open ${detected[0].name}`, DASHBOARD_OPTION] };
  }

  return { header: `Found ${detected.length} projects`, options: [...detected.map((d) => `Open ${lineOf(d)}`), DASHBOARD_OPTION] };
}

export type EntryDeps = { entry: Entry; interactive: boolean; detected: Detected[]; pick: (menu: Menu) => Promise<number> };

export async function entryOutcome({ entry, interactive, detected, pick }: EntryDeps): Promise<EntryOutcome> {
  const route = routeOf({ entry, interactive });
  if (route === Route.Dashboard) {
    return { outcome: Outcome.Dashboard };
  }
  if (route === Route.Project || detected.length === 0) {
    return { outcome: Outcome.Default };
  }

  const chosen = await pick(menuOf(detected));
  const project = detected[chosen];

  return project ? { outcome: Outcome.Project, app: project.app } : { outcome: Outcome.Dashboard };
}
