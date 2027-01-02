import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename } from 'node:path';
import { desktopSettingsText, recentsOf } from '../../../inspect/src/host/home/recents';
import { freeFolder } from '../../../inspect/src/host/ai/free-folder';
import type { Reach } from '../../../inspect/src/host/peer/away-lines';
import { desktopProjects, elsewhere, projectKey, type Elsewhere } from '../../../inspect/src/host/phone/elsewhere';
import type { HostProject } from './api';

type Computer = { env: NodeJS.ProcessEnv; platform: NodeJS.Platform; home: string };

const PROJECTS_MAX = 50;
const PROJECT_NAME_MAX = 120;

const thisComputer = (): Computer => ({ env: process.env, platform: process.platform, home: homedir() });

const real = (path: string): string | null => {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
};

const openedDirs = (text: string | null): string[] => {
  try {
    const parsed = JSON.parse(text ?? '') as { openDirs?: unknown };

    return Array.isArray(parsed.openDirs) ? parsed.openDirs.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
};

export function computerProjects(current: string, extra: string[] = [], { env, platform, home }: Computer = thisComputer()): HostProject[] {
  const text = desktopSettingsText(platform, env, home);
  const opened = new Set(openedDirs(text).map(real).filter((one): one is string => one !== null));
  const currentRoot = real(current);
  const seen = new Set<string>();
  const projects: HostProject[] = [];
  for (const dir of [...(text ? recentsOf(text).map((recent) => recent.dir) : []), current, ...extra]) {
    if (projects.length >= PROJECTS_MAX) {
      break;
    }
    if (typeof dir !== 'string' || dir === '') {
      continue;
    }
    const root = real(dir);
    if (!root) {
      continue;
    }
    const key = projectKey(root);
    if (seen.has(key)) {
      continue;
    }
    const name = basename(root).trim().slice(0, PROJECT_NAME_MAX);
    if (name === '') {
      continue;
    }
    seen.add(key);
    projects.push({ key, name, open: root === currentRoot || opened.has(root) });
  }

  return projects;
}

export const computerChats = (current: string, { env, platform, home }: Computer = thisComputer(), reach?: Reach): Elsewhere => elsewhere({ projects: () => [...desktopProjects(env, platform, home), freeFolder(home)], current, reach });

export async function hostChats(roots: string[], current: string, appRootOf: (dir: string) => Promise<string | null>): Promise<Elsewhere> {
  const found = new Map<string, string>();
  const settle = () =>
    Promise.all(
      roots
        .filter((root) => !found.has(root))
        .map(async (root) => {
          const app = await appRootOf(root).catch(() => null);
          app && found.set(root, app);
        })
    );
  await settle();

  return elsewhere({ projects: () => roots.flatMap((root) => found.get(root) ?? []), current, settle });
}
