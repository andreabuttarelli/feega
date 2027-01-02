import { homedir } from 'node:os';
import { freeFolder } from '../../../inspect/src/host/ai/free-folder';
import type { Reach } from '../../../inspect/src/host/peer/away-lines';
import { desktopProjects, elsewhere, type Elsewhere } from '../../../inspect/src/host/phone/elsewhere';

type Computer = { env: NodeJS.ProcessEnv; platform: NodeJS.Platform; home: string };

const thisComputer = (): Computer => ({ env: process.env, platform: process.platform, home: homedir() });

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
