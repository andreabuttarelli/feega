import { homedir } from 'node:os';
import type { Reach } from '../../../inspect/src/host/peer/away-lines';
import { desktopProjects, elsewhere, RETRY_MS, type Elsewhere } from '../../../inspect/src/host/phone/elsewhere';

type Computer = { env: NodeJS.ProcessEnv; platform: NodeJS.Platform; home: string };

const thisComputer = (): Computer => ({ env: process.env, platform: process.platform, home: homedir() });

export { RETRY_MS };

export const computerChats = (current: string, { env, platform, home }: Computer = thisComputer(), reach?: Reach): Elsewhere => elsewhere({ projects: () => desktopProjects(env, platform, home), current, reach });

export async function hostChats(roots: string[], current: string, appRootOf: (dir: string) => Promise<string | null>, { retryMs = RETRY_MS }: { retryMs?: number } = {}): Promise<Elsewhere> {
  const found = new Map<string, string | null>();
  const unique = [...new Set(roots)];
  const looking = new Set<string>();
  const tried = new Map<string, number>();
  let away: Elsewhere | null = null;

  const pending = () => unique.filter((root) => found.get(root) == null);

  const look = async (root: string): Promise<void> => {
    if (looking.has(root)) {
      return;
    }
    looking.add(root);
    tried.set(root, Date.now());
    const before = found.get(root) ?? null;
    const at = await Promise.resolve().then(() => appRootOf(root)).catch(() => null);
    found.set(root, at);
    looking.delete(root);
    if (at !== null && at !== before) {
      away?.refresh();
    }
  };

  const retry = (): void => {
    const now = Date.now();
    pending().forEach((root) => {
      const last = tried.get(root);
      if (looking.has(root) || (last !== undefined && now - last < retryMs)) {
        return;
      }
      void look(root);
    });
  };

  await Promise.all(unique.map(look));
  away = elsewhere({
    projects: () => {
      retry();

      return unique.map((root) => found.get(root) ?? root);
    },
    current,
    retryMs,
    pending: () => pending().length > 0
  });

  return away;
}
