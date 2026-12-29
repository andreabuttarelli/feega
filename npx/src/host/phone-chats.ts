import { homedir } from 'node:os';
import type { Reach } from '../../../inspect/src/host/peer/away-lines';
import { desktopProjects, elsewhere, type Elsewhere } from '../../../inspect/src/host/phone/elsewhere';

type Computer = { env: NodeJS.ProcessEnv; platform: NodeJS.Platform; home: string };

const thisComputer = (): Computer => ({ env: process.env, platform: process.platform, home: homedir() });

export const computerChats = (current: string, { env, platform, home }: Computer = thisComputer(), reach?: Reach): Elsewhere => elsewhere({ projects: () => desktopProjects(env, platform, home), current, reach });

export async function hostChats(roots: string[], current: string, appRootOf: (dir: string) => Promise<string | null>): Promise<Elsewhere> {
  const found = (await Promise.all(roots.map(appRootOf))).flatMap((root) => root ?? []);

  return elsewhere({ projects: () => found, current });
}
