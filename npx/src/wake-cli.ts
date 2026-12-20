import { WakeResult } from '../../inspect/src/host/wake/wake';

type Wakeup = { dir: string; find: (dir: string) => Promise<string | null>; wake: (root: string) => Promise<WakeResult>; say: (line: string) => void };

export async function runWake({ dir, find, wake, say }: Wakeup): Promise<number> {
  const root = await find(dir);
  if (!root) {
    say(`feega: no app found in ${dir}`);

    return 1;
  }
  if ((await wake(root)) === WakeResult.Worked) {
    say(`feega: a proposal is ready in ${root}`);
  }

  return 0;
}
