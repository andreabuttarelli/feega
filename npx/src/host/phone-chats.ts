import { homedir } from 'node:os';
import type { Reach } from '../../../inspect/src/host/peer/away-lines';
import { desktopProjects, elsewhere, type Elsewhere } from '../../../inspect/src/host/phone/elsewhere';

type Computer = { env: NodeJS.ProcessEnv; platform: NodeJS.Platform; home: string };

const thisComputer = (): Computer => ({ env: process.env, platform: process.platform, home: homedir() });

export const RETRY_MS = 30_000;

export const computerChats = (current: string, { env, platform, home }: Computer = thisComputer(), reach?: Reach): Elsewhere => elsewhere({ projects: () => desktopProjects(env, platform, home), current, reach });

export async function hostChats(roots: string[], current: string, appRootOf: (dir: string) => Promise<string | null>, { retryMs = RETRY_MS }: { retryMs?: number } = {}): Promise<Elsewhere> {
  const found = new Map<string, string | null>();
  const unique = [...new Set(roots)];
  let timer: ReturnType<typeof setTimeout> | null = null;

  const look = async (root: string): Promise<void> => {
    const at = await Promise.resolve().then(() => appRootOf(root)).catch(() => null);
    found.set(root, at);
  };

  const pending = () => unique.filter((root) => found.get(root) == null);

  function again(): void {
    timer = null;
    void Promise.all(pending().map(look)).then(schedule);
  }

  function schedule(): void {
    if (timer || pending().length === 0) {
      return;
    }
    timer = setTimeout(again, retryMs);
    timer.unref?.();
  }

  await Promise.all(unique.map(look));
  schedule();

  return elsewhere({ projects: () => unique.map((root) => found.get(root) ?? root), current });
}
