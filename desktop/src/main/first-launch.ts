import { isAbsolute, resolve } from 'node:path';
import { chosenApp, type Tree } from '../../../inspect/src/host/app-root';
import { SCHEME } from './deep-link';

export enum Launch {
  Project = 'project',
  Home = 'home'
}

export type LaunchPlan = { step: Launch.Project; dir: string } | { step: Launch.Home };

type Where = { argv: string[]; cwd: string; packaged: boolean; nowhere: string[] };

const APP_SCRIPTS = { packaged: 0, development: 1 };

const isPath = (arg: string) => !arg.startsWith('-') && !arg.startsWith(`${SCHEME}://`);

export function launchCandidates({ argv, cwd, packaged, nowhere }: Where): string[] {
  const given = argv
    .slice(1)
    .filter(isPath)
    .slice(packaged ? APP_SCRIPTS.packaged : APP_SCRIPTS.development)
    .map((arg) => (isAbsolute(arg) ? arg : resolve(cwd, arg)));

  return [...given, ...(nowhere.includes(cwd) ? [] : [cwd])];
}

const firstApp = async (apps: { app: string }[]) => apps[0]?.app ?? null;

export async function launchPlan(candidates: string[], tree: Tree): Promise<LaunchPlan> {
  for (const dir of candidates) {
    if ((await chosenApp(dir, dir, tree, firstApp)) !== null) {
      return { step: Launch.Project, dir };
    }
  }

  return { step: Launch.Home };
}
