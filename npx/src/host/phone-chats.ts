import { homedir } from 'node:os';
import { desktopProjects, elsewhere, type Elsewhere } from '../../../inspect/src/host/phone/elsewhere';

type Computer = { env: NodeJS.ProcessEnv; platform: NodeJS.Platform; home: string };

const thisComputer = (): Computer => ({ env: process.env, platform: process.platform, home: homedir() });

export const computerChats = (current: string, { env, platform, home }: Computer = thisComputer()): Elsewhere => elsewhere({ projects: () => desktopProjects(env, platform, home), current });

export async function hostChats(roots: string[], current: string, appRootOf: (dir: string) => Promise<string | null>): Promise<Elsewhere> {
  const found = (await Promise.all(roots.map(appRootOf))).flatMap((root) => root ?? []);

  return elsewhere({ projects: () => found, current });
}
