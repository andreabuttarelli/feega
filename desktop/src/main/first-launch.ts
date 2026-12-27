import { statSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { chosenApp, type Tree } from '../../../inspect/src/host/app-root';
import { SCHEME } from './deep-link';

export enum Launch {
  Project = 'project',
  Home = 'home'
}

export type LaunchPlan = { step: Launch.Project; dir: string } | { step: Launch.Home };

type Where = { argv: string[]; cwd: string; packaged: boolean };

const APP_SCRIPTS = { packaged: 0, development: 1 };

const isPath = (arg: string) => !arg.startsWith('-') && !arg.startsWith(`${SCHEME}://`);

export function launchCandidates({ argv, cwd, packaged }: Where): string[] {
  return argv
    .slice(1)
    .filter(isPath)
    .slice(packaged ? APP_SCRIPTS.packaged : APP_SCRIPTS.development)
    .map((arg) => (isAbsolute(arg) ? arg : resolve(cwd, arg)));
}

const isFolder = (path: string) => statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

export async function launchPlan(given: string[], cwd: string, nowhere: string[], tree: Tree): Promise<LaunchPlan> {
  const asked = given.find(isFolder);
  if (asked) {
    return { step: Launch.Project, dir: asked };
  }
  const hasApp = !nowhere.includes(cwd) && (await chosenApp(cwd, cwd, tree)) !== null;

  return hasApp ? { step: Launch.Project, dir: cwd } : { step: Launch.Home };
}
