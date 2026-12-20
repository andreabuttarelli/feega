import { WakeResult } from '../../inspect/src/host/wake/wake';
import { Schedule } from './args';

type Registered = Schedule.Install | Schedule.Uninstall;

type Wakeup = {
  dir: string;
  schedule: Schedule;
  find: (dir: string) => Promise<string | null>;
  wake: (root: string) => Promise<WakeResult>;
  register: (mode: Registered, root: string) => Promise<void>;
  disclosure?: string | null;
  say: (line: string) => void;
};

const INSTALLED = 'feega: installed. It checks every 30 minutes; undo with feega wake --uninstall';
const UNINSTALLED = 'feega: uninstalled. Nothing runs in the background.';

async function schedule(mode: Registered, root: string, { register, disclosure, say }: Wakeup): Promise<number> {
  if (mode === Schedule.Install && disclosure) {
    say(`feega: ${disclosure}`);
  }
  await register(mode, root);
  say(mode === Schedule.Install ? INSTALLED : UNINSTALLED);

  return 0;
}

export async function runWake(wakeup: Wakeup): Promise<number> {
  const root = await wakeup.find(wakeup.dir);
  if (!root) {
    wakeup.say(`feega: no app found in ${wakeup.dir}`);

    return 1;
  }
  if (wakeup.schedule !== Schedule.Now) {
    return schedule(wakeup.schedule, root, wakeup);
  }
  if ((await wakeup.wake(root)) === WakeResult.Worked) {
    wakeup.say(`feega: a proposal is ready in ${root}`);
  }

  return 0;
}
